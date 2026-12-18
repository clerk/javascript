---
'@clerk/react': major
---

**Breaking:** `clerk.navigate()` from `useClerk()` now returns your router's promise. Before, it always returned `undefined`.

- `await clerk.navigate()` used to continue right away. Now it waits for as long as your router does.
- An effect can no longer return the call. React treats what an effect returns as its cleanup function, so it throws `destroy is not a function` when the component unmounts. TypeScript already reports this as an error. Wrap the call in braces:

```diff
- useEffect(() => clerk.navigate('/dashboard'), [clerk]);
+ useEffect(() => {
+   void clerk.navigate('/dashboard');
+ }, [clerk]);
```
