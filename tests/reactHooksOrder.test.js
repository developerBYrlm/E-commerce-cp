import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { transformSync } from "esbuild";
import * as espree from "espree";

function walkFiles(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(walkFiles(full));
    else if (/\.(jsx|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function isHookCall(node) {
  if (!node || node.type !== "CallExpression") return null;
  const callee = node.callee;
  const name =
    callee.type === "Identifier"
      ? callee.name
      : callee.type === "MemberExpression" && callee.property?.type === "Identifier"
        ? callee.property.name
        : null;
  return name && /^use[A-Z0-9]/.test(name) ? name : null;
}

function getFnName(node, parent) {
  if (node.id?.name) return node.id.name;
  if (parent?.type === "VariableDeclarator" && parent.id?.name) return parent.id.name;
  if (parent?.type === "ExportDefaultDeclaration") return "default";
  return "<anonymous>";
}

function isComponentOrHookName(name) {
  return /^[A-Z]/.test(name) || /^use[A-Z0-9]/.test(name);
}

function containsReturn(node) {
  if (!node || typeof node !== "object") return false;
  if (
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "ArrowFunctionExpression"
  ) {
    return false;
  }
  if (node.type === "ReturnStatement") return true;
  for (const key of Object.keys(node)) {
    if (key === "loc") continue;
    const val = node[key];
    if (Array.isArray(val) && val.some(containsReturn)) return true;
    if (val && typeof val.type === "string" && containsReturn(val)) return true;
  }
  return false;
}

function findHookOrderViolations(srcRoot) {
  const violations = [];

  for (const file of walkFiles(srcRoot)) {
    const src = fs.readFileSync(file, "utf8");
    const { code } = transformSync(src, {
      loader: file.endsWith(".jsx") ? "jsx" : "js",
      jsx: "transform",
      sourcemap: false,
    });
    const ast = espree.parse(code, { ecmaVersion: "latest", sourceType: "module", loc: true });

    function analyzeFunction(fnNode, parent) {
      const fnName = getFnName(fnNode, parent);
      const validScope = isComponentOrHookName(fnName);
      let seenConditionalReturnLine = null;

      function visit(node, condContext, insideTopBlock, parentNode) {
        if (!node || typeof node !== "object") return;
        if (
          (node.type === "FunctionDeclaration" ||
            node.type === "FunctionExpression" ||
            node.type === "ArrowFunctionExpression") &&
          node !== fnNode
        ) {
          analyzeFunction(node, parentNode);
          return;
        }

        const hookName = isHookCall(node);
        if (hookName) {
          if (!validScope) {
            violations.push(`${path.basename(file)} ${fnName} -> ${hookName} in non-component`);
          } else if (condContext) {
            violations.push(`${path.basename(file)} ${fnName} -> ${hookName} inside ${condContext}`);
          } else if (seenConditionalReturnLine) {
            violations.push(`${path.basename(file)} ${fnName} -> ${hookName} after conditional return`);
          }
        }

        if (node.type === "IfStatement") {
          visit(node.test, condContext, false, node);
          visit(node.consequent, "if-branch", false, node);
          visit(node.alternate, "else-branch", false, node);
          if (insideTopBlock && containsReturn(node) && !seenConditionalReturnLine) {
            seenConditionalReturnLine = node.loc?.start?.line || 1;
          }
          return;
        }
        if (node.type === "SwitchStatement") {
          visit(node.discriminant, condContext, false, node);
          for (const c of node.cases || []) visit(c, "switch", false, node);
          if (insideTopBlock && containsReturn(node) && !seenConditionalReturnLine) {
            seenConditionalReturnLine = node.loc?.start?.line || 1;
          }
          return;
        }
        if (
          ["ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement"].includes(node.type)
        ) {
          visit(node.body, "loop", false, node);
          return;
        }
        if (node.type === "ConditionalExpression") {
          visit(node.test, condContext, false, node);
          visit(node.consequent, "ternary", false, node);
          visit(node.alternate, "ternary", false, node);
          return;
        }
        if (node.type === "LogicalExpression") {
          visit(node.left, condContext, false, node);
          visit(node.right, "logical-expression", false, node);
          return;
        }

        for (const key of Object.keys(node)) {
          if (key === "loc" || key === "start" || key === "end") continue;
          const val = node[key];
          if (Array.isArray(val)) {
            for (const item of val) {
              if (item && typeof item.type === "string") visit(item, condContext, false, node);
            }
          } else if (val && typeof val.type === "string") {
            visit(val, condContext, false, node);
          }
        }
      }

      if (fnNode.body?.type === "BlockStatement") {
        for (const stmt of fnNode.body.body) visit(stmt, null, true, fnNode.body);
      } else if (fnNode.body) {
        visit(fnNode.body, null, true, fnNode);
      }
    }

    for (const stmt of ast.body) {
      if (stmt.type === "FunctionDeclaration") analyzeFunction(stmt, ast);
      else if (stmt.type === "ExportDefaultDeclaration" || stmt.type === "ExportNamedDeclaration") {
        if (stmt.declaration?.type === "FunctionDeclaration") analyzeFunction(stmt.declaration, stmt);
        else if (stmt.declaration?.type === "VariableDeclaration") {
          for (const d of stmt.declaration.declarations) {
            if (d.init && ["ArrowFunctionExpression", "FunctionExpression"].includes(d.init.type)) {
              analyzeFunction(d.init, d);
            }
          }
        }
      } else if (stmt.type === "VariableDeclaration") {
        for (const d of stmt.declarations) {
          if (d.init && ["ArrowFunctionExpression", "FunctionExpression"].includes(d.init.type)) {
            analyzeFunction(d.init, d);
          }
        }
      }
    }
  }

  return violations;
}

test("All React components in frontend/src obey Rules of Hooks on initial load and refresh", () => {
  const srcDir = path.resolve("frontend/src");
  const violations = findHookOrderViolations(srcDir);
  assert.deepEqual(violations, []);
});
