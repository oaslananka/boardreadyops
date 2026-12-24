import { App, applyDocumentTheme } from "@modelcontextprotocol/ext-apps";
import { type BoardView, boardView } from "./render.js";

function requiredElement<Element extends HTMLElement = HTMLElement>(id: string): Element {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing board view element: ${id}`);
  return element as Element;
}

const headline = requiredElement("headline");
const picture = requiredElement<HTMLImageElement>("picture");
const problems = requiredElement("problems");
const note = requiredElement("note");
const open = requiredElement<HTMLButtonElement>("open");

const app = new App({ name: "BoardReadyOps board", version: "1.0.0" });
let link: string | undefined;

// Text only: rule titles and messages come from somebody's repository.
function show(view: BoardView): void {
  headline.textContent = view.headline;
  picture.hidden = !view.picture;
  if (view.picture) picture.src = view.picture;
  problems.replaceChildren(
    ...view.problems.map((problem) => {
      const item = document.createElement("li");
      item.className = problem.blocks ? "block" : "look";
      item.textContent = `${problem.title} (${problem.count})`;
      return item;
    }),
  );
  note.textContent = view.note;
  link = view.link;
  open.hidden = !link;
}

app.ontoolresult = (result) => {
  show(boardView(result));
};
app.onhostcontextchanged = (context) => {
  if (context.theme) applyDocumentTheme(context.theme);
};
open.addEventListener("click", () => {
  if (link) void app.openLink({ url: link });
});

try {
  await app.connect();
  const theme = app.getHostContext()?.theme;
  if (theme) applyDocumentTheme(theme);
} catch {
  headline.textContent = "The board view could not connect.";
}
