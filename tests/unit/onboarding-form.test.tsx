import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import OnboardingForm from "@/components/OnboardingForm";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const emptyLoad = { user: { email: "seller@example.com" }, draft: null, store: null };
const savedLoad = {
  user: { email: "seller@example.com" },
  draft: {
    business_name: "Aster Studio",
    business_category: "Handmade & crafts",
    contact_person: "Asha Rao",
    store_name: "Aster Store",
    slug: "aster-store",
    whatsapp_number: "+919876543210",
    current_step: 3,
  },
  store: null,
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("OnboardingForm state machine", () => {
  it("shows a safe loading failure with retry instead of rendering a dead form", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ error: { message: "database unavailable", request_id: "load-1" } }, 500));
    vi.stubGlobal("fetch", fetchMock);
    render(<OnboardingForm />);

    expect(await screen.findByRole("alert")).toHaveTextContent("We could not load your saved onboarding progress.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /save and continue/i })).not.toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(response(emptyLoad));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByLabelText("Business name")).toBeVisible());
  });

  it("restores the saved step and values after the initial load", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(savedLoad)));
    render(<OnboardingForm />);

    expect(await screen.findByLabelText("WhatsApp number")).toHaveValue("+919876543210");
    expect(screen.getByLabelText(/Business email/)).toBeInTheDocument();
    expect(screen.getByText("Contact")).toBeVisible();
  });

  it("keeps the reserved-store activation steps readable and removes the old payment-status footer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({
      user: { email: "seller@example.com" },
      draft: null,
      store: { id: "store-1", name: "Aster Store", slug: "aster-store", lifecycle_status: "unpublished", is_published: false },
      subscription: null,
      paymentRequired: true,
    })));
    render(<OnboardingForm />);

    expect(await screen.findByRole("heading", { name: "Your store is reserved." })).toBeVisible();
    expect(screen.getByText("Store details saved")).toBeVisible();
    expect(screen.getByText("Payment verification")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Refresh payment status" })).not.toBeInTheDocument();
    expect(screen.queryByText("You cannot enter the dashboard until verification succeeds.")).not.toBeInTheDocument();
    expect(screen.getAllByText("Razorpay payment")).toHaveLength(3);
  });

  it("does not advance or show success before the server confirms a save", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(emptyLoad))
      .mockResolvedValueOnce(response({ error: { message: "temporary save failure", request_id: "save-1" } }, 500))
      .mockResolvedValueOnce(response({ ok: true, saved: true, currentStep: 2 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<OnboardingForm />);
    await screen.findByLabelText("Business name");

    fireEvent.change(screen.getByLabelText("Business name"), { target: { value: "Aster Studio" } });
    fireEvent.change(screen.getByLabelText("Business category"), { target: { value: "Handmade & crafts" } });
    fireEvent.change(screen.getByLabelText("Contact person"), { target: { value: "Asha Rao" } });
    fireEvent.click(screen.getByRole("button", { name: /save and continue/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("temporary save failure");
    expect(screen.getByLabelText("Business name")).toHaveValue("Aster Studio");
    expect(screen.queryByLabelText("Store display name")).not.toBeInTheDocument();
    expect(screen.queryByText("Progress saved. You can safely come back later.")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /save and continue/i }));
    await waitFor(() => expect(screen.getByLabelText("Store display name")).toBeVisible());
    expect(screen.getByRole("status")).toHaveTextContent("Progress saved");
  });

  it("ignores repeated Save and Continue clicks while one request is pending", async () => {
    let resolveSave: (value: Response) => void = () => undefined;
    const pendingSave = new Promise<Response>((resolve) => { resolveSave = resolve; });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response(emptyLoad))
      .mockReturnValueOnce(pendingSave);
    vi.stubGlobal("fetch", fetchMock);
    render(<OnboardingForm />);
    await screen.findByLabelText("Business name");

    fireEvent.change(screen.getByLabelText("Business name"), { target: { value: "Aster Studio" } });
    fireEvent.change(screen.getByLabelText("Business category"), { target: { value: "Other" } });
    fireEvent.change(screen.getByLabelText("Contact person"), { target: { value: "Asha Rao" } });
    const button = screen.getByRole("button", { name: /save and continue/i });
    fireEvent.click(button);
    fireEvent.click(button);

    expect(fetchMock).toHaveBeenCalledTimes(2); // initial GET plus exactly one POST
    resolveSave(response({ ok: true, saved: true, currentStep: 2 }));
    await waitFor(() => expect(screen.getByLabelText("Store display name")).toBeVisible());
  });
});
