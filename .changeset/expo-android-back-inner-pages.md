---
'@clerk/expo-native-components': patch
---

Fix Android's system back closing the whole route from an inner page of `<UserProfileView />` or `<AuthView />`. Back now goes one page back inside the component, like the arrow in its header. On the first page, back is still handled by your app's navigation.
