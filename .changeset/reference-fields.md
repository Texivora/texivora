---
"@texivora/studio": minor
"@texivora/backend": minor
"@texivora/kernel": minor
"@texivora/database": minor
---

Collections get a Reference field type, which points at an item of another collection of the project, or of the same one. The item form searches that collection for the item, and the table shows its title. A reference must point at an item in the same data, live or development, and a collection cannot be deleted while another collection's fields point at it. Copying live data into development data now keeps each item's ID, so references hold in the copies.
