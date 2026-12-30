import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentType } from "react";
import { Route as AuthRoute } from "@/routes/auth";
import { Route as ForgotRoute } from "@/routes/forgot-password";
import { Route as ResetRoute } from "@/routes/reset-password";

const AuthPage = AuthRoute.options.component as ComponentType;
const Forgot = ForgotRoute.options.component as ComponentType;
const Reset = ResetRoute.options.component as ComponentType;

const mock = vi.hoisted(() => ({
  signin: vi.fn(), signup: vi.fn(), resend: vi.fn(), recover: vi.fn(), update: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options, useSearch: () => ({}) }),
  useNavigate: () => mock.navigate,
  Link: ({ children }: { children: React.ReactNode }) => <a href="/auth">{children}</a>,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: {
    getSession: () => Promise.resolve({ data: { session: { user: { id: "test" } } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    signInWithPassword: mock.signin, signUp: mock.signup, resend: mock.resend,
    resetPasswordForEmail: mock.recover, updateUser: mock.update,
  } },
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("auth error recovery", () => {
  it("allows a legacy short password to reach Auth and recovers after a network rejection", async () => {
    mock.signin.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<AuthPage />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.test" } });
    fireEvent.change(screen.getByLabelText("密碼"), { target: { value: "old123" } });
    fireEvent.click(screen.getByRole("button", { name: "登入" }));
    await waitFor(() => expect(mock.signin).toHaveBeenCalledWith({ email: "test@example.test", password: "old123" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("網路連線失敗");
    expect(screen.getByRole("button", { name: "登入" })).not.toBeDisabled();
  });
  it("still enforces eight characters for new passwords", () => {
    render(<AuthPage />);
    fireEvent.click(screen.getByRole("tab", { name: "註冊" }));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.test" } });
    fireEvent.change(screen.getByLabelText("密碼"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "建立帳號" }));
    expect(screen.getByRole("alert")).toHaveTextContent("至少 8");
    expect(mock.signup).not.toHaveBeenCalled();
  });
  it("unlocks recovery requests after a network failure", async () => {
    mock.recover.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<Forgot />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.test" } });
    fireEvent.click(screen.getByRole("button", { name: "寄送重設連結" }));
    await screen.findByText(/網路連線失敗/);
    expect(screen.getByRole("button", { name: "寄送重設連結" })).not.toBeDisabled();
  });
  it("unlocks password reset after a network failure", async () => {
    mock.update.mockRejectedValueOnce(new Error("Failed to fetch"));
    render(<Reset />);
    await screen.findByLabelText("新密碼");
    fireEvent.change(screen.getByLabelText("新密碼"), { target: { value: "example123" } });
    fireEvent.change(screen.getByLabelText("再次輸入"), { target: { value: "example123" } });
    fireEvent.click(screen.getByRole("button", { name: "儲存新密碼" }));
    await screen.findByText(/網路連線失敗/);
    expect(screen.getByRole("button", { name: "儲存新密碼" })).not.toBeDisabled();
  });
});
