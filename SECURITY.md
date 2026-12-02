# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Email **priyanshukumarpk3645736@gmail.com** with:

- a description of the issue,
- steps to reproduce,
- the browser and version you used.

You will get a response as soon as possible, usually within a few days.

## Scope

DevToolbox is a static, client-side site:

- No backend, database, accounts or cookies.
- No analytics or third-party scripts.
- User input never leaves the browser tab.

The most relevant risks are therefore DOM-based (for example, unsafe HTML injection in the Markdown preview or a malicious URL). Reports about escaped HTML, unsafe link schemes, or service-worker cache poisoning are welcome.

## Supported versions

The latest commit on `main` is supported. There are no versioned releases yet.
