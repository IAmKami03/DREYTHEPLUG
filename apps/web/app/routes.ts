import { type RouteConfig, index, layout, prefix, route } from "@react-router/dev/routes";

export default [
  route("sitemap.xml", "routes/sitemap.tsx"),
  route("robots.txt", "routes/robots.tsx"),

  ...prefix("admin", [
    layout("routes/admin/layout.tsx", [
      index("routes/admin/dashboard.tsx"),
      route("products", "routes/admin/products.tsx"),
      route("products/new", "routes/admin/product-edit.tsx", { id: "admin-product-new" }),
      route("products/:id", "routes/admin/product-edit.tsx", { id: "admin-product-edit" }),
      route("products/import", "routes/admin/import.tsx"),
      route("categories", "routes/admin/taxonomy.tsx", { id: "admin-categories" }),
      route("brands", "routes/admin/taxonomy.tsx", { id: "admin-brands" }),
    ]),
  ]),

  layout("routes/store-layout.tsx", [
    index("routes/home.tsx"),
    route("category/:slug", "routes/category.tsx"),
    route("brand/:slug", "routes/brand.tsx"),
    route("search", "routes/search.tsx"),
    route("product/:slug", "routes/product.tsx"),
    route("sign-in", "routes/sign-in.tsx"),
    route("sign-up", "routes/sign-up.tsx"),
    route("forgot-password", "routes/forgot-password.tsx"),
    route("reset-password", "routes/reset-password.tsx"),
    route("account", "routes/account.tsx"),
    route("*", "routes/not-found.tsx"),
  ]),
] satisfies RouteConfig;
