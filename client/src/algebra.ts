type Linear = { x: bigint; constant: bigint; denominator: bigint };
class EquationError extends Error {
  readonly outcome: "unreadable" | "unsupported";

  constructor(outcome: "unreadable" | "unsupported") {
    super(outcome);
    this.outcome = outcome;
  }
}

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

function linear(x: bigint, constant: bigint, denominator = 1n): Linear {
  const divisor = gcd(gcd(x, constant), denominator);
  const scale = denominator < 0n ? -divisor : divisor;
  return { x: x / scale, constant: constant / scale, denominator: denominator / scale };
}

function add(left: Linear, right: Linear, sign = 1n): Linear {
  return linear(
    left.x * right.denominator + sign * right.x * left.denominator,
    left.constant * right.denominator + sign * right.constant * left.denominator,
    left.denominator * right.denominator,
  );
}

function multiply(left: Linear, right: Linear): Linear {
  if (left.x && right.x) throw new EquationError("unsupported");
  return linear(
    left.x * right.constant + right.x * left.constant,
    left.constant * right.constant,
    left.denominator * right.denominator,
  );
}

function parseSide(input: string): Linear {
  const number = /^(?:\d+(?:\.\d+)?|\.\d+)$/;
  const tokens = input.match(/\d+(?:\.\d+)?|\.\d+|[x()+*/-]/g) ?? [];
  if (tokens.join("") !== input.replace(/\s/g, "")) {
    throw new EquationError("unreadable");
  }

  let cursor = 0;

  function atom(): Linear {
    const token = tokens[cursor++];
    if (token === "+") return atom();
    if (token === "-") return multiply(linear(0n, -1n), atom());
    if (token === "x") return linear(1n, 0n);
    if (token === "(") {
      const value = sum();
      if (tokens[cursor++] !== ")") throw new EquationError("unreadable");
      return value;
    }
    if (token && number.test(token)) {
      const [whole, fraction = ""] = token.split(".");
      return linear(0n, BigInt(whole + fraction), 10n ** BigInt(fraction.length));
    }
    throw new EquationError("unreadable");
  }

  function product(): Linear {
    let value = atom();
    while (cursor < tokens.length) {
      const op = tokens[cursor];
      if (op === "*") {
        cursor++;
        value = multiply(value, atom());
      } else if (op === "/") {
        cursor++;
        const divisor = atom();
        if (divisor.x || !divisor.constant) throw new EquationError("unsupported");
        value = multiply(value, linear(0n, divisor.denominator, divisor.constant));
        // Ask for parentheses when implicit multiplication follows division.
        if (tokens[cursor] === "x" || tokens[cursor] === "(") {
          throw new EquationError("unreadable");
        }
      } else if (op === "x" || op === "(") {
        value = multiply(value, atom());
      } else {
        break;
      }
    }
    return value;
  }

  function sum(): Linear {
    let value = product();
    while (tokens[cursor] === "+" || tokens[cursor] === "-") {
      const sign = tokens[cursor++] === "-" ? -1n : 1n;
      value = add(value, product(), sign);
    }
    return value;
  }

  const value = sum();
  if (cursor !== tokens.length) throw new EquationError("unreadable");
  return value;
}

function same(a: Linear, b: Linear): boolean {
  return a.x === b.x && a.constant === b.constant && a.denominator === b.denominator;
}

const variable = linear(1n, 0n);

function normalize(text: string) {
  if (text.length > 160) throw new EquationError('unreadable')
  return text.toLowerCase().replace(/[०-९]/g,d=>String(d.charCodeAt(0)-2406))
    .replace(/[−–]/g,'-').replace(/[×·]/g,'*').replace(/÷/g,'/')
}

function format(v: Linear): string {
  if (v.denominator !== 1n) return '(' + format(linear(v.x,v.constant)) + ')/' + v.denominator
  if (!v.x) return String(v.constant)
  const x = (v.x === 1n ? '' : v.x === -1n ? '-' : String(v.x)) + 'x'
  return x + (!v.constant ? '' : v.constant > 0n ? ' + '+v.constant : ' - '+(-v.constant))
}
const numberText = (v: Linear) => v.denominator === 1n ? String(v.constant) : v.constant+'/'+v.denominator
export type Pair = { left: Linear; right: Linear }
export const show = (p: Pair) => format(p.left)+' = '+format(p.right)
export function parse(text: string): Pair {
  const sides = normalize(text).split('=')
  if (sides.length !== 2) throw new EquationError('unreadable')
  return {left:parseSide(sides[0]),right:parseSide(sides[1])}
}
export function solution(p: Pair) {
  const r=add(p.left,p.right,-1n)
  if (!r.x) return r.constant ? 'none' : 'all'
  return numberText(linear(0n,-r.constant,r.x))
}
export const finished = (p: Pair) =>
  (same(p.left,variable) && !p.right.x) || (same(p.right,variable) && !p.left.x)
export type Op = 'add'|'subtract'|'multiply'|'divide'|'swap'|'simplify'
export function apply(p: Pair, op: Op, raw: string): Pair {
  if (op==='swap') return {left:p.right,right:p.left}
  if (op==='simplify') return p
  const term=parseSide(normalize(raw))
  if (op==='add'||op==='subtract') {
    const sign=op==='add'?1n:-1n
    return {left:add(p.left,term,sign),right:add(p.right,term,sign)}
  }
  if (term.x || !term.constant) throw new EquationError('unsupported')
  const factor=op==='divide'?linear(0n,term.denominator,term.constant):term
  return {left:multiply(p.left,factor),right:multiply(p.right,factor)}
}
export function check(p: Pair, op: Op, raw: string, next: Pair) {
  const expected=apply(p,op,raw)
  const l=same(expected.left,next.left), r=same(expected.right,next.right)
  if (l&&r) {
    if (op!=='simplify' && same(p.left,next.left)&&same(p.right,next.right)) return 'unchanged'
    return 'ok'
  }
  if (solution(p)===solution(next)) return 'different'
  return l?'right':r?'left':'both'
}

export function hint(p: Pair): [Op,string] | null {
  if (finished(p)) return null
  if (!p.left.x && p.right.x) return ['swap','']
  if (p.right.x) return ['subtract',format(linear(p.right.x,0n,p.right.denominator))]
  if (p.left.constant) return [p.left.constant<0n?'add':'subtract',
    numberText(linear(0n,p.left.constant<0n?-p.left.constant:p.left.constant,p.left.denominator))]
  if (p.left.x) return ['divide',numberText(linear(0n,p.left.x,p.left.denominator))]
  return null
}
export function proof(p: Pair) {
  const r=add(p.left,p.right,-1n)
  if (!r.x) return r.constant?'0 ≠ '+(-r.constant):'0 = 0'
  const x=linear(0n,-r.constant,r.x)
  const evaluate=(v:Linear)=>linear(0n,v.x*x.constant+v.constant*x.denominator,v.denominator*x.denominator)
  return 'x = '+numberText(x)+'   →   '+numberText(evaluate(p.left))+' = '+numberText(evaluate(p.right))
}
export function generate(index: number) {
  const a=2+index%8, b=1+(index*7)%13, x=(index*5)%17-8
  switch(index%3) {
    case 0:return a+'x + '+b+' = '+(a*x+b)
    case 1:return a+'(x - '+b+') = x + '+(a*(x-b)-x)
    default:return '(x + '+b+')/'+a+' = '+(x+1)+'/3'
  }
}
