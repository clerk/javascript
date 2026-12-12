import { type RouteConfig, index, route } from '@react-router/dev/routes';

export default [
  index('routes/home.tsx'),
  route('sign-in/*', 'routes/sign-in.tsx'),
  route('sign-up/*', 'routes/sign-up.tsx'),
  route('protected', 'routes/protected.tsx'),
  route('preview-switcher', 'routes/preview-switcher.tsx'),
  route('preview-profile', 'routes/preview-profile.tsx'),
] satisfies RouteConfig;
