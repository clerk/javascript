---
'@clerk/mosaic': patch
---

The code cards in `<SignUp />` and the sign-in flow wait for the code to be sent before checking a code typed while it sends, with Continue pending. Before, Clerk refused that code with "You need to send a verification code before attempting to verify." If the send fails, its error shows and the code isn't checked.
