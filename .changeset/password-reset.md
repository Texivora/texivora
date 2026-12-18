---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/website": patch
---

Reset a forgotten password from the sign-in page. Studio emails a link that works once, for an hour, and signs the account out everywhere when it is used. The answer and its timing are the same whether or not an address has an account. In development, Studio and Website run through portless at `https://studio.texivora.localhost` and `https://texivora.localhost`, so a password manager can keep one saved address.
