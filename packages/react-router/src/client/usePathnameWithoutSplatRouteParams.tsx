import { useRef } from 'react';
import { useLocation, useParams } from 'react-router';

const decodePathSegments = (segments: string[]) => {
  try {
    return segments.map(segment => decodeURIComponent(segment));
  } catch {
    return segments;
  }
};

export const usePathnameWithoutSplatRouteParams = () => {
  const params = useParams();
  const { pathname } = useLocation();

  // Get the splat route params
  // React Router stores splat route params in an object with a key of '*'
  // If there are no splat route params, we fallback to an empty string
  const splatRouteParam = params['*'] || '';

  // Remove the path segments that the splat route param was read from
  // so we end up with the pathname where the components are mounted at
  // eg /user/123/profile/security will return /user/123/profile as the path
  const pathSegments = pathname.split('/');
  const decodedSegments = decodePathSegments(pathSegments);
  const splatIndex = splatRouteParam
    ? decodedSegments.findIndex(
        (_, index) => decodedSegments.slice(index).join('/').replace(/%2F/g, '/') === splatRouteParam,
      )
    : -1;
  const mountSegments = splatIndex === -1 ? pathSegments : pathSegments.slice(0, splatIndex);

  const computedPath = `/${mountSegments.filter(Boolean).join('/')}`;

  // Stabilize the base path to prevent race conditions during navigation away.
  // When the router navigates to a different route, useLocation() returns the
  // new pathname before this component unmounts. This causes the basePath to change,
  // which makes the SignIn/SignUp catch-all route fire RedirectToSignIn incorrectly.
  // Matches the pattern used in @clerk/nextjs usePathnameWithoutCatchAll.
  const stablePath = useRef(computedPath);
  return stablePath.current;
};
