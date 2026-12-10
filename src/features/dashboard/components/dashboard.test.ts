// @vitest-environment jsdom
import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as itemCache from "../item-cache";
import { Dashboard } from "./dashboard";

type CreatedItem = {
  id: string;
  title: string;
  quantity: number;
  is_completed: boolean;
};

function setup() {
  const pending: {
    title: string;
    resolve: (response: Response) => void;
  }[] = [];
  const saved: CreatedItem[] = [];
  vi.spyOn(itemCache, "readItemCache").mockResolvedValue(null);
  vi.spyOn(itemCache, "writeItemCache").mockResolvedValue();
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/lists") {
        return Promise.resolve(Response.json({ lists: [{ id: "list-1", name: "買い物" }] }));
      }
      if (url === "/invitations") {
        return Promise.resolve(Response.json({ invitations: [] }));
      }
      if (url.startsWith("/lists/list-1/items?")) {
        return Promise.resolve(Response.json({ items: saved, pagination: { total: saved.length } }));
      }
      if (url === "/lists/list-1/items" && init?.method === "POST") {
        const { title } = JSON.parse(String(init.body)) as { title: string };
        return new Promise<Response>((resolve) => pending.push({ title, resolve }));
      }
      throw new Error(`Unexpected request: ${url}`);
    }),
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { networkMode: "always" } },
  });
  render(createElement(QueryClientProvider, { client }, createElement(Dashboard, { email: "test@example.com", userId: "user-1" })));
  return {
    pending,
    succeed(index: number) {
      const item = { id: `item-${index}`, title: pending[index].title, quantity: 1, is_completed: false };
      saved.unshift(item);
      pending[index].resolve(Response.json({ item }, { status: 201 }));
    },
    fail(index: number) {
      pending[index].resolve(Response.json({ error: "保存エラー" }, { status: 500 }));
    },
  };
}

async function openAndAdd(title: string) {
  fireEvent.click(await screen.findByRole("button", { name: "アイテムを追加" }));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("商品名"), { target: { value: title } });
  fireEvent.click(within(dialog).getByRole("button", { name: "追加" }));
  expect(screen.queryByRole("dialog")).toBeNull();
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("アイテムの追加", () => {
  it("モーダルを閉じ、保存中も別の追加を受け付け、後の入力を消さない", async () => {
    const request = setup();
    await screen.findByText("右下の＋から買い物を追加しましょう");
    await openAndAdd("牛乳");
    await waitFor(() => expect(request.pending).toHaveLength(1));
    const row = screen.getByText("牛乳").closest("article")!;
    expect(within(row).getByRole("button", { name: "アイテムを編集" }).hasAttribute("disabled")).toBe(true);
    await openAndAdd("卵");
    await waitFor(() => expect(request.pending).toHaveLength(2));
    fireEvent.click(screen.getByRole("button", { name: "アイテムを追加" }));
    const input = screen.getByLabelText("商品名") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "パン" } });
    await act(async () => request.succeed(0));
    expect(input.value).toBe("パン");
    expect(screen.getByRole("dialog")).toBeTruthy();
    await act(async () => request.succeed(1));
    await waitFor(() => expect(screen.getByText("卵")).toBeTruthy());
    expect(input.value).toBe("パン");
  });

  it("並行追加の失敗だけを取り消し、対象とエラーを表示する", async () => {
    const request = setup();
    await screen.findByText("右下の＋から買い物を追加しましょう");
    await openAndAdd("牛乳");
    await openAndAdd("卵");
    await waitFor(() => expect(request.pending).toHaveLength(2));
    await act(async () => request.fail(0));
    await waitFor(() => expect(screen.queryByText("牛乳")).toBeNull());
    expect(screen.getByText("卵")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("「買い物」の「牛乳」の追加に失敗しました: 保存エラー");
    await act(async () => request.succeed(1));
    await waitFor(() => expect(screen.getByText("卵")).toBeTruthy());
  });
});
