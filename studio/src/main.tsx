import { createRoot } from "react-dom/client";
import { readPiece, type Piece } from "./model";
import { App } from "./ui/App";
import "./ui/styles.css";

/** A new version of the page reloads it. The open paper is handed across, so nothing typed is lost. */
let open: Piece | null = null;

function start(data: unknown): void {
  const root = document.getElementById("root");
  if (!root) return;
  const carried = readPiece((data as { open?: unknown } | null | undefined)?.open);
  createRoot(root).render(<App carried={carried} onOpen={(piece) => (open = piece)} />);
}

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ open }));
if (hot?.ready) hot.ready(start);
else start(hot?.data);
