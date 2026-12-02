---
name: jf-coding-conventions
description: Apply jfdevelops coding conventions when implementing or reviewing JavaScript, TypeScript, or React code. Read before editing code; use the target project's toolchain and framework.
---

# Coding conventions

The code-style baseline is the Code styling section of `jfdevelops/glammed-by-arielie`'s `AGENTS.md`.

Read the target manifest, formatter, compiler configuration, and relevant source before changing code. Use configured commands and installed APIs. Preserve the user's existing edits and keep changes within the requested behavior. These conventions do not select optional frameworks or dependencies.

## Functions and callbacks

Use `function` declarations when defining new top-level functions and React components. A function-valued `const` binding is appropriate for the result of a higher-order function, which can then be called later; do not define top-level functions with `const` and an arrow function.

Use arrow functions for function-valued props and callbacks. The exception is a prop or callback defining a React component, where a named `function` helps identify the component in React DevTools.

## Spacing and grouping

- Put a blank line before every `return` statement that follows another statement in the same block. A `return` that is the first statement in a block goes directly after the opening brace, with no blank line.
- Put a blank line before and after functions and brace-delimited code blocks, separating them from neighboring statements. This describes separation between code units, not padding inside every object literal or JSX expression.
- Never put a blank line directly after an opening brace or directly before a closing brace.
- Group related variable declarations together and related functions together; keep unrelated declarations from interleaving those groups.
- Use braces for every `if`, `for`, and `while` body.
- Keep the spacing policy consistent across formatter choices. The selected formatter may control indentation, quotes, and semicolons; it must not weaken these required spacing rules.

```ts
function describeSkill(name: string) {
  const normalizedName = name.trim();
  const hasName = normalizedName.length > 0;

  if (!hasName) {
    return 'Unnamed skill';
  }

  return normalizedName;
}

function describeSkills(names: string[]) {
  return names.map((name) => describeSkill(name));
}
```

A skill documents this policy; generated formatter/linter configuration and project checks must enforce it. Do not claim automatic enforcement until those tools are configured and verified.

## Types and file organization

Use template literals for interpolated strings instead of string concatenation with +. Keep numeric addition as arithmetic. Enforce this preference with the project's lint checks.

Let TypeScript infer return types unless a public contract, overload, assertion signature, recursion, or inference limitation requires an annotation. Preserve inference through schemas and factories. Validate unknown input at boundaries and narrow it before use. Fix type mismatches at their source instead of hiding them with broad casts, `any`, or disabled checks.

Keep one component, hook, or cohesive helper concern per file. In apps, import from defining files instead of creating barrel or compatibility re-exports. Libraries may use deliberate public entry points and exports. Keep framework-independent logic separate from framework adapters when both exist.

Define a route's primary page component directly in its route file, alongside its route configuration and page-specific hooks. Do not create a thin route wrapper that imports its sole page from a `page.tsx` file or a route-named component directory. This route module is one cohesive concern and is the exception to splitting configuration and components into separate files.

Colocate shared route layouts with their route family: for example, `routes/_auth/-layout.tsx`, `routes/_auth/login.tsx` and `routes/_auth/signup.tsx`. Keep login and signup page components inline in their respective route files. Reserve route-private `components/` and `utils/` directories for genuine supporting components and utilities, respecting the router's non-route convention (`-components/`, `-utils/` for TanStack Router). Put support files at the nearest owning route, name them within that context, and avoid redundant page folders. Keep genuinely reusable UI in the shared UI package rather than duplicating it under routes.

## React composition

For TanStack Router routes, always define search validation as a Zod schema in its own named variable and pass that schema to `validateSearch`. Infer search types from the schema; do not use hand-written parsing callbacks or duplicate search type annotations.

Prefer composable shared UI primitives with children, className and native element props. Keep content, ordering and presentation regions under the caller's control. For example, compose PageHeader, PageTitle, PageDescription, PageActions and PageContent inside Page instead of accepting title/description/actions props on a fixed Page template. Domain data and event callbacks remain appropriate on feature-specific components; do not turn reusable presentation into a closed configuration API.

When React Layout is selected, compose recurring resource-page structure once in its shared renderer. Use schema-backed options with props.include for page configuration and props.custom for runtime data/state. Preserve caller composition through React node slots. Use generated resource pages for this standard structure; reserve makeComposable for actual structural customization rather than copying the shared header/content template into every route.

When React is present, put conditional class-name logic in the project's `cn` utility rather than directly in `className`. Reuse existing UI primitives and keep presentation independent of data fetching. Apply framework-specific guidance only when that framework is selected in the project.

## Verification

Verify changed behavior with the configured checks. Add tests for meaningful regressions and contracts; library public types also need consumer compilation where affected. Report checks actually run and any limitations. This skill grants no authorization to commit, publish, deploy, or mutate unrelated systems.
