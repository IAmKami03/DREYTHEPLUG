import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("routes/store-layout.tsx", [
    index("routes/home.tsx"),
    route("sign-in", "routes/sign-in.tsx"),
    route("sign-up", "routes/sign-up.tsx"),
    route("forgot-password", "routes/forgot-password.tsx"),
    route("reset-password", "routes/reset-password.tsx"),
    route("account", "routes/account.tsx"),
    route("*", "routes/not-found.tsx"),
  ]),
] satisfies RouteConfig;
