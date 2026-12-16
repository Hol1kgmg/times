import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { send, stop } from "#/pages/ask/model/ask-store";
import type { Viewer } from "#/shared/auth";
import { Sidebar } from "./sidebar";

// ChannelNav は __root__ の context から viewer を読むので、RouterContextProvider だけの withRouter では描けない
const router = createRouter({
  routeTree: createRootRoute({ component: Sidebar }),
  history: createMemoryHistory({ initialEntries: ["/timeline"] }),
  context: { viewer: {} satisfies Viewer },
});

const untilAborted = async (signal: AbortSignal) => {
  // oxlint-disable-next-line promise/avoid-new -- abort を待つ Promise は包むほかなく、Promise.withResolvers は lib の対象外
  await new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(new DOMException("止めました", "AbortError"));
    });
  });
};

// 準備のまま止めておくため、作り終えない偽の AI で問いを送る
const askRunning = () => {
  const real = Object.getOwnPropertyDescriptor(globalThis, "LanguageModel");
  const done = new AbortController();
  Object.defineProperty(globalThis, "LanguageModel", {
    configurable: true,
    value: {
      create: async () => {
        await untilAborted(done.signal);
      },
    },
  });
  void send("CSS の新しい機能", "story", []);
  return () => {
    void stop();
    done.abort();
    if (real === undefined) {
      Reflect.deleteProperty(globalThis, "LanguageModel");
    } else {
      Object.defineProperty(globalThis, "LanguageModel", real);
    }
  };
};

const meta = {
  component: Sidebar,
  render: () => <RouterProvider router={router} />,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof Sidebar>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
// モバイルのメニューも同じ ChannelNav なので、開いたときの #ask の行はこれと同じ形になる
export const AskRunning: Story = { beforeEach: askRunning };
