export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "ParcelShield BD API",
    version: "1.0.0",
    description:
      "Multi-Tenant F-Commerce Order Operations, COD Fraud Intelligence & Multi-Courier Orchestration API",
  },
  servers: [{ url: "/api/v1", description: "API v1" }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
      tenantHeader: {
        type: "apiKey",
        in: "header",
        name: "X-Tenant-Id",
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new user and initial shop workspace",
        responses: { "201": { description: "User & workspace created" } },
      },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Login with email and password",
        responses: { "200": { description: "Access token issued" } },
      },
    },
    "/orders": {
      get: {
        tags: ["Orders"],
        summary: "List tenant-scoped orders with cursor pagination",
        security: [{ bearerAuth: [], tenantHeader: [] }],
        responses: { "200": { description: "Paginated orders" } },
      },
      post: {
        tags: ["Orders"],
        summary: "Create a new order and trigger async COD risk scoring",
        security: [{ bearerAuth: [], tenantHeader: [] }],
        responses: { "201": { description: "Order created" } },
      },
    },
    "/fraud/check": {
      post: {
        tags: ["Fraud"],
        summary: "Run deterministic COD fraud risk check on a BD phone number",
        security: [{ bearerAuth: [], tenantHeader: [] }],
        responses: { "200": { description: "Risk score and courier history" } },
      },
    },
    "/orders/{id}/ship": {
      post: {
        tags: ["Couriers"],
        summary: "Idempotently book a parcel with Steadfast, Pathao, or RedX",
        security: [{ bearerAuth: [], tenantHeader: [] }],
        responses: { "201": { description: "Shipment booked" } },
      },
    },
  },
};
