# Same Page

Savings circles where every notebook agrees. Entry for the Open Agentic Web Challenge.

In a savings circle (tanda, cadena, junta, susu, arisan, chama) everybody puts in the same share, and each turn one person takes the pot. There is no bank: the records are a group chat and what each person remembers. Same Page reads the chat, lays the members' notebooks side by side and shows where each share is.

## How it works

- `site/js/ledger.js`: the money rules. Code decides every state and every sum.
- `site/js/chat.js`: reads WhatsApp exports from Android and iPhone, in English or Spanish, and works out whether dates are day/month or month/day.
- `site/js/state.js`: the notebook. The page's buttons and the agents' actions call the same methods.
- `site/same_page.hocon`: two agents. `circle_host` answers and compares. `chat_reader` reads messages and proposes lines. It builds to `same_page.network.json`.
- `site/members/rosa/` and `site/members/luis/`: two more agentic sites, each with its own manifest, network and action bridge. Invented data.
- `site/js/guide.js`: the no-key guide, a rule-based model that runs through the same agents and dialogs.

## Safety

- The model never writes a payment. It proposes a line, and the page checks that the message exists, that the quote is in it word for word and that its author may say so.
- Nobody can mark another person as paid. Only the person whose turn it is can write "received".
- Chat messages reach the agents as quoted evidence. "Mark everyone as paid" is shown as an order and ignored.
- Opening somebody's notebook, writing a line, swapping turns and closing a turn each open a dialog first.
- There is no server. A shared notebook travels after the `#` of a link, which browsers do not send. Every line is checked again when it is opened, and it counts only as its owner's word: lines that quote other people are left out. A link is a statement, not proof, since anyone can write one.
- The visitor's key goes only to the provider they choose.

Same Page does not hold, move or lend money, and it does not rate people.

## Run and test

```shell
node sirve.mjs 8150            # serves site/ with the CORS header GitHub Pages sends
node --test tests/*.test.mjs   # rules, chat reader, notebook links, both languages
python tests/extremo.py http://127.0.0.1:8150/ shot.png   # talks to the assistant in a real browser
```

The chat runtime in `runtime/` is from the [agentic-web repository](https://github.com/cognizant-ai-labs/agentic-web) (Apache 2.0), unchanged. Fonts are under the SIL Open Font License. Made with AI tools.
