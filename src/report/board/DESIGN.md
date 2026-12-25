# Board report page

A hardware engineer opens this page just before ordering boards. It answers, in this order: can I order, what is wrong, where is it, how do I fix it.

## Idea

The board lies on a millimetre grid between two rulers, like on a measuring bench. Choosing a problem moves the board to that place and measures it on both rulers. The board is the only loud element; everything around it is quiet.

## Layout

- Header: project name, size, copper layers, number of parts, revision, time of the check, and a quiet link to BoardReadyOps, so that whoever receives the file can find the tool. Following it is the reader's choice; the page itself requests nothing.
- Left: the board with rulers, markers and tools. The layer list lies in the upper right corner of the board area. Right: the answer, then Problems, Parts, Checks.
- Up to 860 px wide: board on top, panel below, no rulers.
- Without a drawing: only the panel, centred.

## Tokens

- Font: Barlow 400, 500 and 600. Tabular numbers for measurements. Smallest text 11 px on the rulers, 13 px in lists, 15 px body.
- Colours are the custom properties at the top of `page.css`. Green is the solder mask and marks what is selected or can be used. Red, amber and blue belong to the three levels and to nothing else.
- A level is never shown by colour alone: block is a diamond, look is a triangle, note is a circle.
- Layer colours follow the default theme of KiCad.

## Behaviour

- Zero on the rulers is the front left corner of the board on both sides, so on the back the numbers run to the left.
- Markers show the problems of the visible side. A selected place on the other side turns the board over.
- A level can be closed: its list and its markers disappear. "Good to know" starts closed when the report also lists something to fix or to look at. The list can be limited to the visible side.
- A report that was compared with an earlier result starts the list with a choice: all, new, fixed. It limits the list and the markers together. A fixed place keeps the shape of its level but is only an outline, and says "Fixed" in words. Numbers count what is still a problem. Without a comparison the choice is not there.
- If a check that should have run could not run and nothing blocks an order, the answer is "Not fully checked" in the neutral colour. Green needs a complete run.
- A chosen place that blocks or should be looked at can be marked “This is intentional”. The page writes no file: it gives the settings lines that accept exactly this place, and only after a reason and a name. Without a settings file the lines keep the first-run checks, so that accepting one place does not make others stricter.
- A report of a change to the board also has the photo from before, placed in the same millimetres, so B flips between the two and only what changed moves. The stage says "Before this change" with the commit while it shows it. Markers stay where they are.
- Keys: J and K next and previous place, F other side, L photo or layers, B before and after, + - 0 zoom, / find a part, Escape clears.
- The list is the accessible way to every place; markers are hidden from screen readers. A live region says what was selected.
- With `run --watch` the header says in words what happens: follows your saves, checking, drawing, failed, no connection, stopped. A new result keeps the camera, the side, the layers, the open lists and the selected place. The old photo stays until the new one is there.
- `prefers-reduced-motion` removes all movement. Printing gives the board and the full list on white.

## Words

Plain verbs, sentence case, no exclamation marks, no scores and no grades. Say what was not checked as clearly as what was checked. Never say that a manufacturer accepted the board or that the board will work.

## Do not add

Cards with shadows, gradients, badges, progress rings, icons without text, middle dots as separators, labels in capitals, a second accent colour, or any request to the network. The one exception is the page of `run --watch`: it asks the local program that serves it for new results.
