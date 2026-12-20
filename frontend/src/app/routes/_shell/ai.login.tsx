import { createFileRoute } from "@tanstack/react-router";
import { AiLoginPage } from "#/pages/ai-login";

export const Route = createFileRoute("/_shell/ai/login")({ component: AiLoginPage });
