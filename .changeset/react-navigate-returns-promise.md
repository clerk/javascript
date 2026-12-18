---
'@clerk/react': patch
---

Fix `clerk.navigate()` from `useClerk()` so it returns your router's promise. Before, it always returned `undefined`, so `await clerk.navigate()` continued right away. Now it waits for as long as your router does.

If an effect returns the call, wrap it in braces. React treats what an effect returns as its cleanup function, so returning the promise throws `destroy is not a function` when the component unmounts. TypeScript already reports this as an error.

```diff
- useEffect(() => clerk.navigate('/dashboard'), [clerk]);
+ useEffect(() => {
+   void clerk.navigate('/dashboard');
+ }, [clerk]);
```
