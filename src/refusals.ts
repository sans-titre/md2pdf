// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2026 Baptiste Laporte

// The reader's refusals, with Tampon's own sentences added to its catalogs:
// they say "this template" and "this document" and name the pasted text in
// Tampon's words (messages/). The reader keeps one list of catalogs, so this is
// said once, here, for every module that refuses.

import { noting, Refusal, refuse, say, together, useMessages } from "../reader/index.js";
import { MESSAGES_DIR } from "./config";

useMessages(MESSAGES_DIR);

export { noting, Refusal, refuse, say, together };
