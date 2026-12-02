/**
 * Intérprete real (Lexer + Parser descendente recursivo + Evaluador AST)
 * para el subconjunto documentado de Arduino C++ en CircuitForge.
 *
 * Soporta:
 *  - Tipos: int, bool, float, long, unsigned long, const, void
 *  - Control de flujo: if/else, while, for, return, operador ternario ?:
 *  - Funciones de usuario, setup() y loop()
 *  - API Arduino: pinMode, digitalWrite, digitalRead, delay, millis, tone, noTone, Serial.begin/print/println
 *  - Constantes: HIGH, LOW, INPUT, OUTPUT, INPUT_PULLUP, true, false
 */

export type PinModeValue = 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'

export interface CompileDiagnostic {
  readonly line: number
  readonly message: string
}

export interface GpioRuntimeState {
  mode: PinModeValue
  outputHigh: boolean
  toneHz: number
}

export interface RuntimeHardwareCallbacks {
  readonly isInputOnly?: (gpio: number) => boolean
  readonly supportsPullup?: (gpio: number) => boolean
  readonly readDigitalPin: (gpio: number, mode: PinModeValue) => boolean
  readonly onPinMode?: (gpio: number, mode: PinModeValue) => void
  readonly onDigitalWrite?: (gpio: number, high: boolean) => void
  readonly onTone?: (gpio: number, hz: number) => void
  readonly onSerial?: (line: string) => void
}

type TokenKind = 'num' | 'str' | 'id' | 'op' | 'punc' | 'eof'
interface Token {
  kind: TokenKind
  val: string
  line: number
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-='])
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '=', '<', '>', '!', '&', '|'])
const PUNCS = new Set(['(', ')', '{', '}', ';', ',', ':', '?', '.'])

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  let line = 1
  const len = source.length

  while (i < len) {
    const ch = source.charAt(i)
    if (ch === '\n') {
      line++
      i++
      continue
    }
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '/' && source.charAt(i + 1) === '/') {
      while (i < len && source.charAt(i) !== '\n') i++
      continue
    }
    if (ch === '/' && source.charAt(i + 1) === '*') {
      i += 2
      while (i < len && !(source.charAt(i) === '*' && source.charAt(i + 1) === '/')) {
        if (source.charAt(i) === '\n') line++
        i++
      }
      i += 2
      continue
    }
    if (ch === '#') {
      // #define NAME VALUE
      const rest = source.slice(i)
      const defMatch = rest.match(/^#define\s+([A-Za-z_]\w*)\s+([^\r\n/]+)/)
      if (defMatch && defMatch[1] && defMatch[2]) {
        tokens.push({ kind: 'id', val: 'const', line })
        tokens.push({ kind: 'id', val: 'int', line })
        tokens.push({ kind: 'id', val: defMatch[1], line })
        tokens.push({ kind: 'op', val: '=', line })
        tokens.push(...tokenize(defMatch[2]))
        tokens.push({ kind: 'punc', val: ';', line })
      }
      while (i < len && source.charAt(i) !== '\n') i++
      continue
    }
    if (ch === '"') {
      i++
      let str = ''
      while (i < len && source.charAt(i) !== '"') {
        if (source.charAt(i) === '\\' && i + 1 < len) {
          i++
          str += source.charAt(i) === 'n' ? '\n' : source.charAt(i)
        } else {
          str += source.charAt(i)
        }
        i++
      }
      i++
      tokens.push({ kind: 'str', val: str, line })
      continue
    }
    if (/\d/.test(ch)) {
      let num = ''
      while (i < len && /[\d.]/.test(source.charAt(i))) num += source.charAt(i++)
      tokens.push({ kind: 'num', val: num, line })
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      let id = ''
      while (i < len && /[A-Za-z0-9_]/.test(source.charAt(i))) id += source.charAt(i++)
      tokens.push({ kind: 'id', val: id, line })
      continue
    }
    const two = source.slice(i, i + 2)
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ kind: 'op', val: two, line })
      i += 2
      continue
    }
    if (ONE_CHAR_OPS.has(ch)) {
      tokens.push({ kind: 'op', val: ch, line })
      i++
      continue
    }
    if (PUNCS.has(ch)) {
      tokens.push({ kind: 'punc', val: ch, line })
      i++
      continue
    }
    throw new ParseError(`Carácter no reconocido '${ch}'`, line)
  }

  tokens.push({ kind: 'eof', val: '', line })
  return tokens
}

class ParseError extends Error {
  constructor(
    message: string,
    public readonly line: number,
  ) {
    super(message)
  }
}

type Value = number | boolean | string

type Expr =
  | { kind: 'lit'; val: Value; line: number }
  | { kind: 'var'; name: string; line: number }
  | { kind: 'unary'; op: string; expr: Expr; line: number }
  | { kind: 'binary'; op: string; left: Expr; right: Expr; line: number }
  | { kind: 'ternary'; cond: Expr; thenExpr: Expr; elseExpr: Expr; line: number }
  | { kind: 'assign'; op: string; name: string; expr: Expr; line: number }
  | { kind: 'update'; op: '++' | '--'; name: string; prefix: boolean; line: number }
  | { kind: 'call'; callee: string; args: Expr[]; line: number }

type Stmt =
  | { kind: 'block'; body: Stmt[]; line: number }
  | { kind: 'varDecl'; name: string; init: Expr | null; line: number }
  | { kind: 'expr'; expr: Expr; line: number }
  | { kind: 'if'; cond: Expr; thenBranch: Stmt; elseBranch: Stmt | null; line: number }
  | { kind: 'while'; cond: Expr; body: Stmt; line: number }
  | { kind: 'for'; init: Stmt | null; cond: Expr | null; update: Expr | null; body: Stmt; line: number }
  | { kind: 'return'; expr: Expr | null; line: number }

interface FuncDecl {
  name: string
  params: string[]
  body: Stmt
  line: number
}

export interface CompiledProgram {
  readonly globals: readonly Stmt[]
  readonly functions: ReadonlyMap<string, FuncDecl>
}

const TYPE_KEYWORDS = new Set(['void', 'int', 'bool', 'boolean', 'float', 'double', 'long', 'unsigned', 'char', 'byte', 'String'])

class Parser {
  private pos = 0
  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token {
    return (
      this.tokens[this.pos + offset] ??
      this.tokens[this.tokens.length - 1] ?? { kind: 'eof', val: '', line: 1 }
    )
  }
  private next(): Token {
    const t = this.peek()
    if (t.kind !== 'eof') this.pos++
    return t
  }
  private match(kind: TokenKind, val?: string): boolean {
    const t = this.peek()
    if (t.kind !== kind || (val !== undefined && t.val !== val)) return false
    this.pos++
    return true
  }
  private expect(kind: TokenKind, val?: string, msg?: string): Token {
    const t = this.peek()
    if (t.kind !== kind || (val !== undefined && t.val !== val)) {
      throw new ParseError(msg ?? `Se esperaba '${val ?? kind}' y se encontró '${t.val || 'EOF'}'`, t.line)
    }
    return this.next()
  }

  private skipTypeQualifiers(): boolean {
    let saw = false
    while (this.peek().kind === 'id' && (this.peek().val === 'const' || this.peek().val === 'static' || TYPE_KEYWORDS.has(this.peek().val))) {
      this.next()
      saw = true
    }
    return saw
  }

  parseProgram(): CompiledProgram {
    const globals: Stmt[] = []
    const functions = new Map<string, FuncDecl>()

    while (this.peek().kind !== 'eof') {
      const startLine = this.peek().line
      if (!this.skipTypeQualifiers()) {
        throw new ParseError(`Declaración inesperada '${this.peek().val}'`, startLine)
      }
      const name = this.expect('id', undefined, 'Se esperaba un identificador').val
      if (this.match('punc', '(')) {
        const params: string[] = []
        if (!this.match('punc', ')')) {
          do {
            this.skipTypeQualifiers()
            params.push(this.expect('id', undefined, 'Se esperaba nombre de parámetro').val)
          } while (this.match('punc', ','))
          this.expect('punc', ')', 'Falta ) en parámetros')
        }
        const body = this.parseBlock()
        functions.set(name, { name, params, body, line: startLine })
      } else {
        const init = this.match('op', '=') ? this.parseExpr() : null
        this.expect('punc', ';', 'Falta ; al final de la declaración')
        globals.push({ kind: 'varDecl', name, init, line: startLine })
      }
    }

    if (!functions.has('setup')) {
      throw new ParseError('Falta la función obligatoria void setup() { ... }', 1)
    }
    if (!functions.has('loop')) {
      throw new ParseError('Falta la función obligatoria void loop() { ... }', 1)
    }
    return { globals, functions }
  }

  private parseBlock(): Stmt {
    const tok = this.expect('punc', '{', 'Se esperaba {')
    const body: Stmt[] = []
    while (this.peek().kind !== 'eof' && !(this.peek().kind === 'punc' && this.peek().val === '}')) {
      body.push(this.parseStmt())
    }
    this.expect('punc', '}', 'Falta } de cierre de bloque')
    return { kind: 'block', body, line: tok.line }
  }

  private parseStmt(): Stmt {
    const t = this.peek()
    if (t.kind === 'punc' && t.val === '{') return this.parseBlock()
    if (t.kind === 'id' && t.val === 'if') return this.parseIf()
    if (t.kind === 'id' && t.val === 'while') return this.parseWhile()
    if (t.kind === 'id' && t.val === 'for') return this.parseFor()
    if (t.kind === 'id' && t.val === 'return') {
      this.next()
      const expr = this.peek().val === ';' ? null : this.parseExpr()
      this.expect('punc', ';', 'Falta ; después de return')
      return { kind: 'return', expr, line: t.line }
    }
    if (t.kind === 'id' && (t.val === 'const' || TYPE_KEYWORDS.has(t.val))) {
      this.skipTypeQualifiers()
      const name = this.expect('id', undefined, 'Se esperaba nombre de variable').val
      const init = this.match('op', '=') ? this.parseExpr() : null
      this.expect('punc', ';', 'Falta ; al final de la declaración')
      return { kind: 'varDecl', name, init, line: t.line }
    }
    if (this.match('punc', ';')) return { kind: 'block', body: [], line: t.line }
    const expr = this.parseExpr()
    this.expect('punc', ';', 'Falta ; al final de la instrucción')
    return { kind: 'expr', expr, line: t.line }
  }

  private parseIf(): Stmt {
    const tok = this.next()
    this.expect('punc', '(', 'Falta ( después de if')
    const cond = this.parseExpr()
    this.expect('punc', ')', 'Falta ) en condición if')
    const thenBranch = this.parseStmt()
    const elseBranch = this.match('id', 'else') ? this.parseStmt() : null
    return { kind: 'if', cond, thenBranch, elseBranch, line: tok.line }
  }

  private parseWhile(): Stmt {
    const tok = this.next()
    this.expect('punc', '(', 'Falta ( después de while')
    const cond = this.parseExpr()
    this.expect('punc', ')', 'Falta ) en while')
    const body = this.parseStmt()
    return { kind: 'while', cond, body, line: tok.line }
  }

  private parseFor(): Stmt {
    const tok = this.next()
    this.expect('punc', '(', 'Falta ( después de for')
    const init = this.match('punc', ';') ? null : this.parseStmt()
    const cond = this.peek().val === ';' ? null : this.parseExpr()
    this.expect('punc', ';', 'Falta ; en condición de for')
    const update = this.peek().val === ')' ? null : this.parseExpr()
    this.expect('punc', ')', 'Falta ) en for')
    const body = this.parseStmt()
    return { kind: 'for', init, cond, update, body, line: tok.line }
  }

  private parseExpr(): Expr {
    return this.parseAssign()
  }

  private parseAssign(): Expr {
    const left = this.parseTernary()
    const t = this.peek()
    if (t.kind === 'op' && (t.val === '=' || t.val === '+=' || t.val === '-=')) {
      if (left.kind !== 'var') throw new ParseError('Destino de asignación inválido', t.line)
      this.next()
      return { kind: 'assign', op: t.val, name: left.name, expr: this.parseAssign(), line: t.line }
    }
    return left
  }

  private parseTernary(): Expr {
    const cond = this.parseOr()
    if (this.match('punc', '?')) {
      const thenExpr = this.parseExpr()
      this.expect('punc', ':', 'Falta : en operador ternario ?:')
      const elseExpr = this.parseTernary()
      return { kind: 'ternary', cond, thenExpr, elseExpr, line: cond.line }
    }
    return cond
  }

  private parseOr(): Expr {
    let expr = this.parseAnd()
    while (this.match('op', '||')) {
      expr = { kind: 'binary', op: '||', left: expr, right: this.parseAnd(), line: expr.line }
    }
    return expr
  }

  private parseAnd(): Expr {
    let expr = this.parseEquality()
    while (this.match('op', '&&')) {
      expr = { kind: 'binary', op: '&&', left: expr, right: this.parseEquality(), line: expr.line }
    }
    return expr
  }

  private parseEquality(): Expr {
    let expr = this.parseCompare()
    while (this.peek().kind === 'op' && (this.peek().val === '==' || this.peek().val === '!=')) {
      const op = this.next().val
      expr = { kind: 'binary', op, left: expr, right: this.parseCompare(), line: expr.line }
    }
    return expr
  }

  private parseCompare(): Expr {
    let expr = this.parseAdd()
    while (this.peek().kind === 'op' && ['<', '<=', '>', '>='].includes(this.peek().val)) {
      const op = this.next().val
      expr = { kind: 'binary', op, left: expr, right: this.parseAdd(), line: expr.line }
    }
    return expr
  }

  private parseAdd(): Expr {
    let expr = this.parseMul()
    while (this.peek().kind === 'op' && (this.peek().val === '+' || this.peek().val === '-')) {
      const op = this.next().val
      expr = { kind: 'binary', op, left: expr, right: this.parseMul(), line: expr.line }
    }
    return expr
  }

  private parseMul(): Expr {
    let expr = this.parseUnary()
    while (this.peek().kind === 'op' && (this.peek().val === '*' || this.peek().val === '/' || this.peek().val === '%')) {
      const op = this.next().val
      expr = { kind: 'binary', op, left: expr, right: this.parseUnary(), line: expr.line }
    }
    return expr
  }

  private parseUnary(): Expr {
    const t = this.peek()
    if (t.kind === 'op' && (t.val === '!' || t.val === '-')) {
      this.next()
      return { kind: 'unary', op: t.val, expr: this.parseUnary(), line: t.line }
    }
    if (t.kind === 'op' && (t.val === '++' || t.val === '--')) {
      this.next()
      const target = this.expect('id', undefined, 'Se esperaba variable tras incremento').val
      return { kind: 'update', op: t.val, name: target, prefix: true, line: t.line }
    }
    return this.parsePrimary()
  }

  private parsePrimary(): Expr {
    const t = this.next()
    if (t.kind === 'num') return { kind: 'lit', val: Number(t.val), line: t.line }
    if (t.kind === 'str') return { kind: 'lit', val: t.val, line: t.line }
    if (t.kind === 'punc' && t.val === '(') {
      const inner = this.parseExpr()
      this.expect('punc', ')', 'Falta ) de cierre')
      return inner
    }
    if (t.kind === 'id') {
      let callee = t.val
      while (this.match('punc', '.')) {
        callee += `.${this.expect('id', undefined, 'Se esperaba método tras .').val}`
      }
      if (this.match('punc', '(')) {
        const args: Expr[] = []
        if (!this.match('punc', ')')) {
          do {
            args.push(this.parseExpr())
          } while (this.match('punc', ','))
          this.expect('punc', ')', 'Falta ) en llamada a función')
        }
        return { kind: 'call', callee, args, line: t.line }
      }
      if (!callee.includes('.') && (this.peek().kind === 'op' && (this.peek().val === '++' || this.peek().val === '--'))) {
        const op = this.next().val as '++' | '--'
        return { kind: 'update', op, name: callee, prefix: false, line: t.line }
      }
      return { kind: 'var', name: callee, line: t.line }
    }
    throw new ParseError(`Expresión inesperada '${t.val}'`, t.line)
  }
}

export function compileArduinoSketch(source: string):
  | { ok: true; program: CompiledProgram }
  | { ok: false; errors: readonly CompileDiagnostic[] } {
  if (!source.trim()) {
    return { ok: false, errors: [{ line: 1, message: 'El código está vacío. Define void setup() y void loop().' }] }
  }
  try {
    const tokens = tokenize(source)
    const program = new Parser(tokens).parseProgram()
    return { ok: true, program }
  } catch (err) {
    if (err instanceof ParseError) {
      return { ok: false, errors: [{ line: err.line, message: err.message }] }
    }
    return { ok: false, errors: [{ line: 1, message: err instanceof Error ? err.message : 'Error de compilación' }] }
  }
}

class ReturnSignal {
  constructor(public readonly value: Value | undefined) {}
}

export class ArduinoRuntime {
  private readonly globals = new Map<string, Value>([
    ['HIGH', 1],
    ['LOW', 0],
    ['INPUT', 0],
    ['OUTPUT', 1],
    ['INPUT_PULLUP', 2],
    ['true', true],
    ['false', false],
  ])
  private readonly scopes: Map<string, Value>[] = []
  private readonly gpioStates = new Map<number, GpioRuntimeState>()
  private virtualMillis = 0
  private stepBudget = 10_000
  private setupDone = false
  private serialBuffer = ''

  constructor(
    private readonly program: CompiledProgram,
    private readonly hw: RuntimeHardwareCallbacks,
  ) {
    for (const stmt of program.globals) {
      this.execStmt(stmt)
    }
  }

  getPinsSnapshot(): ReadonlyMap<number, GpioRuntimeState> {
    return this.gpioStates
  }

  getElapsedMs(): number {
    return this.virtualMillis
  }

  runSetup(): void {
    if (this.setupDone) return
    this.stepBudget = 10_000
    const setupFn = this.program.functions.get('setup')
    if (setupFn) this.callUserFn(setupFn, [])
    this.setupDone = true
  }

  runLoopTick(): { delayMs: number } {
    if (!this.setupDone) this.runSetup()
    this.stepBudget = 10_000
    const prevMillis = this.virtualMillis
    const loopFn = this.program.functions.get('loop')
    if (loopFn) this.callUserFn(loopFn, [])
    const delta = this.virtualMillis - prevMillis
    return { delayMs: delta > 0 ? delta : 20 }
  }

  private tickBudget(line: number): void {
    if (--this.stepBudget <= 0) {
      throw new ParseError('Límite de instrucciones por ciclo superado (posible bucle infinito).', line)
    }
  }

  private getVar(name: string, line: number): Value {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const val = this.scopes[i]?.get(name)
      if (val !== undefined) return val
    }
    const globalVal = this.globals.get(name)
    if (globalVal !== undefined) return globalVal
    throw new ParseError(`Variable '${name}' no declarada`, line)
  }

  private setVar(name: string, val: Value, line: number): void {
    for (let i = this.scopes.length - 1; i >= 0; i--) {
      const scope = this.scopes[i]
      if (scope?.has(name)) {
        scope.set(name, val)
        return
      }
    }
    if (this.globals.has(name)) {
      this.globals.set(name, val)
      return
    }
    throw new ParseError(`Variable '${name}' no declarada`, line)
  }

  private defineVar(name: string, val: Value): void {
    const top = this.scopes[this.scopes.length - 1]
    if (top) top.set(name, val)
    else this.globals.set(name, val)
  }

  private execStmt(stmt: Stmt): void {
    this.tickBudget(stmt.line)
    switch (stmt.kind) {
      case 'block': {
        this.scopes.push(new Map())
        try {
          for (const inner of stmt.body) this.execStmt(inner)
        } finally {
          this.scopes.pop()
        }
        break
      }
      case 'varDecl': {
        const val = stmt.init ? this.evalExpr(stmt.init) : 0
        this.defineVar(stmt.name, val)
        break
      }
      case 'expr': {
        this.evalExpr(stmt.expr)
        break
      }
      case 'if': {
        if (Boolean(this.evalExpr(stmt.cond))) this.execStmt(stmt.thenBranch)
        else if (stmt.elseBranch) this.execStmt(stmt.elseBranch)
        break
      }
      case 'while': {
        while (Boolean(this.evalExpr(stmt.cond))) {
          this.tickBudget(stmt.line)
          this.execStmt(stmt.body)
        }
        break
      }
      case 'for': {
        this.scopes.push(new Map())
        try {
          if (stmt.init) this.execStmt(stmt.init)
          while (!stmt.cond || Boolean(this.evalExpr(stmt.cond))) {
            this.tickBudget(stmt.line)
            this.execStmt(stmt.body)
            if (stmt.update) this.evalExpr(stmt.update)
          }
        } finally {
          this.scopes.pop()
        }
        break
      }
      case 'return': {
        throw new ReturnSignal(stmt.expr ? this.evalExpr(stmt.expr) : undefined)
      }
    }
  }

  private evalExpr(expr: Expr): Value {
    this.tickBudget(expr.line)
    switch (expr.kind) {
      case 'lit':
        return expr.val
      case 'var':
        return this.getVar(expr.name, expr.line)
      case 'unary': {
        const v = this.evalExpr(expr.expr)
        return expr.op === '!' ? !Boolean(v) : -Number(v)
      }
      case 'ternary': {
        return Boolean(this.evalExpr(expr.cond)) ? this.evalExpr(expr.thenExpr) : this.evalExpr(expr.elseExpr)
      }
      case 'assign': {
        const rhs = this.evalExpr(expr.expr)
        if (expr.op === '=') {
          this.setVar(expr.name, rhs, expr.line)
          return rhs
        }
        const cur = Number(this.getVar(expr.name, expr.line))
        const next = expr.op === '+=' ? cur + Number(rhs) : cur - Number(rhs)
        this.setVar(expr.name, next, expr.line)
        return next
      }
      case 'update': {
        const cur = Number(this.getVar(expr.name, expr.line))
        const next = expr.op === '++' ? cur + 1 : cur - 1
        this.setVar(expr.name, next, expr.line)
        return expr.prefix ? next : cur
      }
      case 'binary': {
        if (expr.op === '&&') return Boolean(this.evalExpr(expr.left)) && Boolean(this.evalExpr(expr.right))
        if (expr.op === '||') return Boolean(this.evalExpr(expr.left)) || Boolean(this.evalExpr(expr.right))
        const l = this.evalExpr(expr.left)
        const r = this.evalExpr(expr.right)
        switch (expr.op) {
          case '+':
            return typeof l === 'string' || typeof r === 'string' ? `${l}${r}` : Number(l) + Number(r)
          case '-':
            return Number(l) - Number(r)
          case '*':
            return Number(l) * Number(r)
          case '/':
            return Number(r) === 0 ? 0 : Number(l) / Number(r)
          case '%':
            return Number(r) === 0 ? 0 : Number(l) % Number(r)
          case '==':
            return Number(l) === Number(r)
          case '!=':
            return Number(l) !== Number(r)
          case '<':
            return Number(l) < Number(r)
          case '<=':
            return Number(l) <= Number(r)
          case '>':
            return Number(l) > Number(r)
          case '>=':
            return Number(l) >= Number(r)
          default:
            return 0
        }
      }
      case 'call':
        return this.evalCall(expr.callee, expr.args, expr.line)
    }
  }

  private evalCall(callee: string, argExprs: Expr[], line: number): Value {
    const args = argExprs.map((a) => this.evalExpr(a))
    switch (callee) {
      case 'pinMode': {
        const gpio = Number(args[0])
        const modeNum = Number(args[1])
        const mode: PinModeValue = modeNum === 1 ? 'OUTPUT' : modeNum === 2 ? 'INPUT_PULLUP' : 'INPUT'
        if (mode === 'OUTPUT' && this.hw.isInputOnly?.(gpio)) {
          throw new ParseError(`GPIO${gpio} es de solo entrada y no admite pinMode(..., OUTPUT).`, line)
        }
        if (mode === 'INPUT_PULLUP' && this.hw.supportsPullup && !this.hw.supportsPullup(gpio)) {
          throw new ParseError(`GPIO${gpio} no dispone de resistencia pull-up interna.`, line)
        }
        this.gpioStates.set(gpio, { mode, outputHigh: false, toneHz: 0 })
        this.hw.onPinMode?.(gpio, mode)
        return 0
      }
      case 'digitalWrite': {
        const gpio = Number(args[0])
        if (this.hw.isInputOnly?.(gpio)) {
          throw new ParseError(`GPIO${gpio} es de solo entrada; digitalWrite() no es compatible.`, line)
        }
        const high = Number(args[1]) !== 0 && Boolean(args[1])
        const prev = this.gpioStates.get(gpio) ?? { mode: 'OUTPUT', outputHigh: false, toneHz: 0 }
        this.gpioStates.set(gpio, { ...prev, outputHigh: high })
        this.hw.onDigitalWrite?.(gpio, high)
        return 0
      }
      case 'digitalRead': {
        const gpio = Number(args[0])
        const mode = this.gpioStates.get(gpio)?.mode ?? 'INPUT'
        return this.hw.readDigitalPin(gpio, mode) ? 1 : 0
      }
      case 'delay': {
        const ms = Math.max(0, Number(args[0]) || 0)
        this.virtualMillis += ms
        return 0
      }
      case 'millis':
        return this.virtualMillis
      case 'tone': {
        const gpio = Number(args[0])
        if (this.hw.isInputOnly?.(gpio)) {
          throw new ParseError(`GPIO${gpio} es de solo entrada; tone() no es compatible.`, line)
        }
        const hz = Math.max(31, Number(args[1]) || 880)
        const prev = this.gpioStates.get(gpio) ?? { mode: 'OUTPUT', outputHigh: true, toneHz: hz }
        this.gpioStates.set(gpio, { ...prev, mode: 'OUTPUT', outputHigh: true, toneHz: hz })
        this.hw.onTone?.(gpio, hz)
        return 0
      }
      case 'noTone': {
        const gpio = Number(args[0])
        const prev = this.gpioStates.get(gpio) ?? { mode: 'OUTPUT', outputHigh: false, toneHz: 0 }
        this.gpioStates.set(gpio, { ...prev, outputHigh: false, toneHz: 0 })
        this.hw.onTone?.(gpio, 0)
        return 0
      }
      case 'Serial.begin':
        return 0
      case 'Serial.print': {
        this.serialBuffer += String(args[0] ?? '')
        return 0
      }
      case 'Serial.println': {
        const lineOut = this.serialBuffer + String(args[0] ?? '')
        this.serialBuffer = ''
        this.hw.onSerial?.(lineOut)
        return 0
      }
      default: {
        const fn = this.program.functions.get(callee)
        if (!fn) throw new ParseError(`Función '${callee}' no definida`, line)
        return this.callUserFn(fn, args) ?? 0
      }
    }
  }

  private callUserFn(fn: FuncDecl, args: Value[]): Value | undefined {
    const scope = new Map<string, Value>()
    for (let idx = 0; idx < fn.params.length; idx++) {
      const paramName = fn.params[idx]
      if (paramName !== undefined) scope.set(paramName, args[idx] ?? 0)
    }
    this.scopes.push(scope)
    try {
      this.execStmt(fn.body)
    } catch (sig) {
      if (sig instanceof ReturnSignal) return sig.value
      throw sig
    } finally {
      this.scopes.pop()
    }
    return undefined
  }
}
