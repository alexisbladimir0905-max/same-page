# Same Page

Savings circles where every notebook agrees. Entry for the Open Agentic Web Challenge.

In a savings circle (tanda, cadena, junta, susu, arisan, chama) everybody puts in the same share, and each turn one person takes the pot. There is no bank: the records are a group chat and what each person remembers. Same Page reads the chat, lays the members' notebooks side by side and shows where each share is.

## How it works

- `site/js/ledger.js`: the money rules. Code decides every state and every sum.
- `site/js/chat.js`: reads exported group chats from Android and iPhone, in English or Spanish, and works out whether dates are day/month or month/day.
- `site/js/state.js`: the notebook. The page's buttons and the agents' actions call the same methods.
- `site/same_page.hocon`: two agents. `circle_host` answers and compares. `chat_reader` reads messages and proposes lines. It builds to `same_page.network.json`.
- Rosa's and Luis's notebooks: two more agentic sites at their own addresses, https://rosa-notebook.github.io and https://luis-notebook.github.io, each with its own manifest, network and action bridge. Invented data. `site/js/members.js` holds the addresses.
- `site/js/guide.js`: the no-key guide, a rule-based model that runs through the same agents and dialogs.

## Safety

- The model never writes a payment. It proposes a line, and the page checks that the message exists, that the quote is in it word for word and that its author may say so.
- Nobody can mark another person as paid. Only the person whose turn it is can write "received".
- A member's site speaks only for the person who keeps it. A notebook in somebody else's name is refused.
- Chat messages reach the agents as quoted evidence. "Mark everyone as paid" is shown as an order and ignored.
- Writing a line, swapping turns and closing a turn each open a dialog first.
- There is no server. A shared notebook travels after the `#` of a link, which browsers do not send. Every line is checked again when it is opened, and it counts only as its owner's word: lines that quote other people are left out. A link is a statement, not proof, since anyone can write one.
- The visitor's key goes only to the provider they choose.

Same Page does not hold, move or lend money, and it does not rate people.

## Linked sites

`circle_host` can ask Rosa's and Luis's networks. Before the first contact with each one, a card names the address and shows the question, which carries a turn number and no names. If the visitor declines, nothing is sent. "Always allow" skips the card for that address until the page is reloaded.

After a yes, the member's network runs in this browser with the visitor's key, and can only read its own notebook. This page also reads that notebook itself. What the member's assistant says never counts: only the published lines do, after `ledger.js` checks them.

## Run and test

```shell
node --test tests/*.test.mjs   # rules, chat reader, notebook links, both languages
# In a real browser: consent cards, what leaves the page, a member's page that lies
python tests/charla.py https://alexisbladimir0905-max.github.io/same-page/ https://rosa-notebook.github.io https://luis-notebook.github.io shot.png
python tests/abuso.py https://alexisbladimir0905-max.github.io/same-page/ https://rosa-notebook.github.io https://luis-notebook.github.io
```

The chat runtime in `runtime/` is from the [agentic-web repository](https://github.com/cognizant-ai-labs/agentic-web) (Apache 2.0), unchanged. Fonts are under the SIL Open Font License. Made with AI tools.
