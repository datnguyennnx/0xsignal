import { describe, expect, it, mock } from "bun:test";
import { Effect, Layer, ManagedRuntime } from "effect";
import { AuthService } from "../application/auth.service";
import { extractSessionToken, readCookie, withAuth } from "../presentation/require-auth";
import type { Session } from "../domain/session";
import { TokenExpired } from "../domain/errors";
import { makeUserId } from "../domain/user";

type AuthServiceShape = (typeof AuthService)["Service"];

const mockUserId = makeUserId("user-1");
const mockSession: Session = {
  userId: mockUserId,
  provider: "google",
  jti: "jti-1",
};

const makeAuthServiceMock = () => ({
  getAuthorizationUrl: mock<AuthServiceShape["getAuthorizationUrl"]>(),
  handleCallback: mock<AuthServiceShape["handleCallback"]>(),
  exchangeCode: mock<AuthServiceShape["exchangeCode"]>(),
  verifyToken: mock<AuthServiceShape["verifyToken"]>(),
  refreshTokens: mock<AuthServiceShape["refreshTokens"]>(),
  logout: mock<AuthServiceShape["logout"]>(),
  getProfile: mock<AuthServiceShape["getProfile"]>(),
  updateProfile: mock<AuthServiceShape["updateProfile"]>(),
});

const makeHandlerMock = () =>
  mock<(session: Session) => Effect.Effect<Response>>().mockImplementation((session: Session) =>
    Effect.succeed(new Response(JSON.stringify({ userId: session.userId }), { status: 200 })),
  );

describe("withAuth guard", () => {
  it("extracts Bearer token and returns session on success", async () => {
    const mockAuthService = makeAuthServiceMock();
    mockAuthService.verifyToken.mockReturnValue(Effect.succeed(mockSession));

    const TestLayer = Layer.succeed(AuthService, mockAuthService);
    const runtime = ManagedRuntime.make(TestLayer);

    const handler = makeHandlerMock();

    const request = new Request("http://localhost/api/auth/me", {
      headers: { Authorization: "Bearer valid-token" },
    });

    const guard = withAuth(handler);
    const result = await runtime.runPromise(guard(request));

    expect(result.status).toBe(200);
    const body: unknown = await result.json();
    expect(body).toMatchObject({ userId: "user-1" });
    expect(mockAuthService.verifyToken).toHaveBeenCalledWith("valid-token");
    expect(handler).toHaveBeenCalledWith(mockSession);
  });

  it("returns 401 when no token is present", async () => {
    const mockAuthService = makeAuthServiceMock();

    const TestLayer = Layer.succeed(AuthService, mockAuthService);
    const runtime = ManagedRuntime.make(TestLayer);

    const handler = makeHandlerMock();
    const request = new Request("http://localhost/api/auth/me");

    const guard = withAuth(handler);
    const result = await runtime.runPromise(guard(request));

    expect(result.status).toBe(401);
    const body: unknown = await result.json();
    expect(body).toMatchObject({ error: "Unauthorized" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("returns 401 when token is expired", async () => {
    const mockAuthService = makeAuthServiceMock();
    mockAuthService.verifyToken.mockReturnValue(Effect.fail(new TokenExpired()));

    const TestLayer = Layer.succeed(AuthService, mockAuthService);
    const runtime = ManagedRuntime.make(TestLayer);

    const handler = makeHandlerMock();
    const request = new Request("http://localhost/api/auth/me", {
      headers: { Authorization: "Bearer expired-token" },
    });

    const guard = withAuth(handler);
    const result = await runtime.runPromise(guard(request));

    expect(result.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes a typed status error through instead of masking it as 500", async () => {
    const mockAuthService = makeAuthServiceMock();
    mockAuthService.verifyToken.mockReturnValue(Effect.succeed(mockSession));

    const TestLayer = Layer.succeed(AuthService, mockAuthService);
    const runtime = ManagedRuntime.make(TestLayer);

    const httpError = {
      status: 404,
      message: "Credential not found",
      code: "NOT_FOUND",
      retryable: false,
    };
    const handler = mock<
      (session: Session) => Effect.Effect<Response, typeof httpError>
    >().mockReturnValue(Effect.fail(httpError));

    const request = new Request("http://localhost/api/keys/cred-1", {
      headers: { Authorization: "Bearer valid-token" },
    });

    const guard = withAuth(handler);
    const result = await runtime.runPromise(guard(request));

    expect(result.status).toBe(404);
    const body: unknown = await result.json();
    expect(body).toMatchObject({ error: "Credential not found", code: "NOT_FOUND" });
  });

  it("returns 500 when the handler dies", async () => {
    const mockAuthService = makeAuthServiceMock();
    mockAuthService.verifyToken.mockReturnValue(Effect.succeed(mockSession));

    const TestLayer = Layer.succeed(AuthService, mockAuthService);
    const runtime = ManagedRuntime.make(TestLayer);

    const handler = mock<(session: Session) => Effect.Effect<Response>>().mockReturnValue(
      Effect.die(new Error("boom")),
    );

    const request = new Request("http://localhost/api/auth/me", {
      headers: { Authorization: "Bearer valid-token" },
    });

    const guard = withAuth(handler);
    const result = await runtime.runPromise(guard(request));

    expect(result.status).toBe(500);
    const body: unknown = await result.json();
    expect(body).toMatchObject({ error: "Internal error" });
  });

  it("extracts token from cookie when no Authorization header", async () => {
    const mockAuthService = makeAuthServiceMock();
    mockAuthService.verifyToken.mockReturnValue(Effect.succeed(mockSession));

    const TestLayer = Layer.succeed(AuthService, mockAuthService);
    const runtime = ManagedRuntime.make(TestLayer);

    const handler = makeHandlerMock();

    const request = new Request("http://localhost/api/auth/me", {
      headers: { cookie: "access_token=cookie-token; other=value" },
    });

    const guard = withAuth(handler);
    const result = await runtime.runPromise(guard(request));

    expect(result.status).toBe(200);
    const body: unknown = await result.json();
    expect(body).toMatchObject({ userId: "user-1" });
    expect(mockAuthService.verifyToken).toHaveBeenCalledWith("cookie-token");
    expect(handler).toHaveBeenCalledWith(mockSession);
  });
});

describe("extractSessionToken", () => {
  it("prefers a Bearer token over the access_token cookie", () => {
    const request = new Request("http://localhost/api/alerts", {
      headers: { Authorization: "Bearer header-token", cookie: "access_token=cookie-token" },
    });

    expect(extractSessionToken(request)).toBe("header-token");
  });

  it("falls back to the access_token cookie", () => {
    const request = new Request("http://localhost/api/alerts", {
      headers: { cookie: "other=value; access_token=cookie-token" },
    });

    expect(extractSessionToken(request)).toBe("cookie-token");
  });

  it("returns null when no token is present", () => {
    expect(extractSessionToken(new Request("http://localhost/api/alerts"))).toBeNull();
  });
});

describe("readCookie", () => {
  it("returns the named cookie value", () => {
    expect(readCookie("refresh_token=abc; Path=/", "refresh_token")).toBe("abc");
  });

  it("returns null for a missing or empty cookie", () => {
    expect(readCookie("other=1", "refresh_token")).toBeNull();
    expect(readCookie("refresh_token=", "refresh_token")).toBeNull();
    expect(readCookie(null, "refresh_token")).toBeNull();
  });
});
