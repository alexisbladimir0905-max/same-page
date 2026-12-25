// What other agent sites may read here: this invented notebook, the same lines the page shows.
import { MemberNotebook } from "../notebook.js";

export const registerActions = (actions) => actions.register(MemberNotebook.action({ availability: "bridge", callerOrigins: ["*"] }));
