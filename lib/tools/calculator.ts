type Token =
  | { type: "number"; value: number }
  | { type: "operator"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "paren"; value: "(" | ")" };

const PRECEDENCE = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  "^": 3
} as const;

function tokenize(expression: string) {
  const tokens: Token[] = [];
  let index = 0;

  while (index < expression.length) {
    const char = expression[index];

    if (/\s/.test(char)) {
      index += 1;
      continue;
    }

    const previous = tokens[tokens.length - 1];
    const unaryMinus =
      char === "-" &&
      (!previous ||
        previous.type === "operator" ||
        (previous.type === "paren" && previous.value === "("));

    if (/\d|\./.test(char) || unaryMinus) {
      let raw = unaryMinus ? "-" : "";
      index += unaryMinus ? 1 : 0;

      while (index < expression.length && /[\d.]/.test(expression[index])) {
        raw += expression[index];
        index += 1;
      }

      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new Error("Invalid number in expression.");
      }
      tokens.push({ type: "number", value });
      continue;
    }

    if (char === "+" || char === "-" || char === "*" || char === "/" || char === "^") {
      tokens.push({ type: "operator", value: char });
      index += 1;
      continue;
    }

    if (char === "(" || char === ")") {
      tokens.push({ type: "paren", value: char });
      index += 1;
      continue;
    }

    throw new Error("Calculator only supports numbers, parentheses, and + - * / ^.");
  }

  return tokens;
}

function toReversePolish(tokens: Token[]) {
  const output: Token[] = [];
  const operators: Token[] = [];

  for (const token of tokens) {
    if (token.type === "number") {
      output.push(token);
      continue;
    }

    if (token.type === "operator") {
      while (operators.length > 0) {
        const top = operators[operators.length - 1];
        if (
          top.type !== "operator" ||
          PRECEDENCE[top.value] < PRECEDENCE[token.value]
        ) {
          break;
        }
        output.push(operators.pop() as Token);
      }
      operators.push(token);
      continue;
    }

    if (token.value === "(") {
      operators.push(token);
      continue;
    }

    while (
      operators.length > 0 &&
      !(operators[operators.length - 1].type === "paren" &&
        operators[operators.length - 1].value === "(")
    ) {
      output.push(operators.pop() as Token);
    }

    if (operators.length === 0) {
      throw new Error("Mismatched parentheses.");
    }

    operators.pop();
  }

  while (operators.length > 0) {
    const token = operators.pop() as Token;
    if (token.type === "paren") throw new Error("Mismatched parentheses.");
    output.push(token);
  }

  return output;
}

export function calculateExpression(expression: string) {
  if (expression.length > 500) {
    throw new Error("Calculator expression is too long.");
  }

  const stack: number[] = [];

  for (const token of toReversePolish(tokenize(expression))) {
    if (token.type === "number") {
      stack.push(token.value);
      continue;
    }

    const right = stack.pop();
    const left = stack.pop();
    if (left === undefined || right === undefined) {
      throw new Error("Invalid calculator expression.");
    }

    if (token.value === "+") stack.push(left + right);
    if (token.value === "-") stack.push(left - right);
    if (token.value === "*") stack.push(left * right);
    if (token.value === "/") {
      if (right === 0) throw new Error("Division by zero.");
      stack.push(left / right);
    }
    if (token.value === "^") stack.push(left ** right);
  }

  if (stack.length !== 1 || !Number.isFinite(stack[0])) {
    throw new Error("Invalid calculator result.");
  }

  return stack[0];
}
