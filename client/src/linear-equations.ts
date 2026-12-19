type Linear = { x: bigint; constant: bigint; denominator: bigint };
type Outcome =
  | "solved"
  | "subtracted"
  | "equivalent"
  | "unchanged"
  | "incorrect"
  | "unreadable"
  | "unsupported";

type Language = "hinglish" | "english";

export type StepFeedback = {
  outcome: Outcome;
  title: string;
  message: string;
};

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
const twoX = linear(2n, 0n);
const start = linear(2n, 3n);

function classify(input: string) {
  if (input.length > 160) throw new EquationError("unreadable");

  const normalized = input
    .toLowerCase()
    .replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966))
    .replace(/[−–]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/");
  if (/[\^²³]/.test(normalized)) throw new EquationError("unsupported");

  const sides = normalized.split("=");
  if (sides.length !== 2) throw new EquationError("unreadable");
  const left = parseSide(sides[0]);
  const right = parseSide(sides[1]);
  const residual = add(left, right, -1n);

  if (!residual.x) {
    return residual.constant ? "incorrect" : "identity";
  }

  const matches = (a: Linear, b: Linear) =>
    (same(left, a) && same(right, b)) || (same(left, b) && same(right, a));

  if (residual.x * 4n + residual.constant) {
    if (matches(twoX, linear(0n, 11n))) return "oneSide";
    if (matches(twoX, linear(0n, 14n))) return "added";
    if (matches(variable, linear(0n, 8n))) return "division";
    return "incorrect";
  }

  if (matches(variable, linear(0n, 4n))) return "solved";
  if (matches(twoX, linear(0n, 8n))) return "subtracted";
  if (matches(start, linear(0n, 11n))) return "unchanged";
  return "equivalent";
}

const feedback = {
  solved: {
    outcome: "solved",
    english: ["Correct solution", "Putting x = 4 into the original equation gives 11 on both sides."],
    hinglish: ["Sahi solution", "Original equation mein x = 4 rakho. Dono sides 11 hoti hain."],
  },
  subtracted: {
    outcome: "subtracted",
    english: ["Valid next step", "Two equal x boxes total eight. How can you find one box's value?"],
    hinglish: ["Sahi step", "Do equal x boxes ki total value 8 hai. Ek box ki value kaise nikaloge?"],
  },
  equivalent: {
    outcome: "equivalent",
    english: ["Equivalent equation", "This keeps the same solution. Can you isolate x next?"],
    hinglish: ["Equivalent equation", "Is equation ka solution same hai. Ab x ko akela kar sakte ho?"],
  },
  unchanged: {
    outcome: "unchanged",
    english: ["Same equation", "Can you simplify it by changing both sides in the same way?"],
    hinglish: ["Equation abhi same hai", "Kya dono sides par same operation karke simplify kar sakte ho?"],
  },
  incorrect: {
    outcome: "incorrect",
    english: ["Recheck your step", "This changes the solution. Write the operation you applied to each side."],
    hinglish: ["Step dobara check karo", "Is step se solution badal gaya. Dono sides par kya operation kiya?"],
  },
  identity: {
    outcome: "incorrect",
    english: ["This loses the value of x", "Both sides are now the same for any x. Keep an equation that still determines x."],
    hinglish: ["x ki value ab determine nahi hoti", "Ab dono sides har x ke liye equal hain. Aisa step try karo jisse x ki value mil sake."],
  },
  oneSide: {
    outcome: "incorrect",
    english: ["Check both sides", "The left side lost three units, but the right side stayed the same. What should change there?"],
    hinglish: ["Dono sides check karo", "Left se 3 units hat gayi, par right side same hai. Wahan kya badlega?"],
  },
  added: {
    outcome: "incorrect",
    english: ["Check the sign", "Which operation cancels +3? Apply it to both sides."],
    hinglish: ["Sign check karo", "+3 ko kaunsa operation cancel karega? Wahi dono sides par lagao."],
  },
  division: {
    outcome: "incorrect",
    english: ["Check the division", "Two x boxes total eight. Divide both sides by the number of boxes."],
    hinglish: ["Division check karo", "Do x boxes ki total value 8 hai. Dono sides ko boxes ki count se divide karo."],
  },
  unreadable: {
    outcome: "unreadable",
    english: ["Can you rewrite your step?", "Write one equation with x and exactly one equals sign. Use brackets to clarify division."],
    hinglish: ["Step dobara likh sakte ho?", "x aur ek equals sign ke saath equation likho. Division clear karne ke liye brackets use karo."],
  },
  unsupported: {
    outcome: "unsupported",
    english: ["Outside this lesson", "Use linear expressions in x. Powers, multiplying two expressions with x, and division by x or zero are outside this checker."],
    hinglish: ["Ye lesson linear equations ke liye hai", "x ki powers, do x expressions ka multiplication aur x ya zero se division yahan check nahi hoga."],
  },
} as const;

export function checkLinearStep(input: string, language: Language): StepFeedback {
  let key: keyof typeof feedback;
  try {
    key = classify(input);
  } catch (error) {
    if (!(error instanceof EquationError)) throw error;
    key = error.outcome;
  }
  const item = feedback[key];
  const [title, message] = item[language];
  return { outcome: item.outcome, title, message };
}