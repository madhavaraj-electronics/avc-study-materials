import React from "react";
import { Link as RouterLink, type LinkProps as RouterLinkProps } from "react-router-dom";

export interface LinkProps extends Omit<RouterLinkProps, "to" | "prefetch"> {
  href: string;
  prefetch?: boolean;
}

export function Link({ href, prefetch: _prefetch, ...props }: LinkProps) {
  void _prefetch;
  return <RouterLink to={href} {...props} />;
}

export default Link;
