## Before opening the new session (operator, in your own terminal)

```bash
nvm use
git switch main
git status                                    # clean, on main
```

No local stack is needed to write the plan: this session reads and writes documents only. No cloud.

## Brief

Make the assistant's page easy to use on a phone. Write a plan of the changes as
`docs/ASSISTANT_PHONE_PLAN.md`; build nothing. Stop for my review when the plan is written.

### Why

The two pictures in this folder, `IMG_6361.PNG` and `IMG_6362.PNG`, show the assistant's page of
the deployed site on an iPhone 15 (Safari, Italian, the keyboard open):

- the page is wider than the screen: the conversation is cut on the left, and I must scroll
  sideways to read it;
- the label "Messaggio" shows as "aggio", the line "Messaggi rimasti oggi" is cut too;
- the button "Invia" is cut on the right (first picture) or seen only after a sideways scroll
  (second picture);
- with the keyboard open, little of the conversation is left to read.

### What I want

On a phone, in every language, with the keyboard open or closed:

1. The page never scrolls sideways. Every message is read whole, its long words and names
   (`cal-user1`, `enri-admin`) wrapped, not cut.
2. The label "Messaggio", the field and the button "Invia" are always seen whole, together,
   with the field wide enough to type in.
3. The latest message is in view after each answer, and the conversation keeps as much of the
   screen as it can.

The desktop page stays as it is.

### What the plan must hold

- **The causes**, found in the code (`frontend/src/views/assistant.view.ts`, the style sheet, the
  page's frame in `frontend/src/views/shell.ts`, `frontend/index.html`), not guessed from the
  pictures. One to check: Safari zooms into a field whose text is smaller than 16 px.
- **The changes**, file by file, in small steps, each one paying off alone. A text a person reads
  stays in `frontend/src/texts/`, in every language.
- **Other screens** with the same fault, if the causes are shared: list them; fix them only if I
  say so.
- **What only a person can see**: how I try each step on my iPhone against the local stack
  before any deploy, and what I look at.
- **The decisions for me**, each with its consequence.

### How to write it

Short and clear: only the key points, in plain words, short sentences, no repetition. Where this
brief is wrong once you have read the code, say so and propose the change. Report in one or two
simple sentences, then what I must decide. Commit only on my word.
