# Requirements: Web page

> `.kiro/specs/web-page/requirements.md`. Feature Spec for PostPal's local web page. Requirements only;
> design and tasks come later. Consistent with `.kiro/specs/post-helper/requirements.md` and the steering files.

## Introduction

PostPal runs in a terminal today. This feature gives the author a web page on their own laptop where they ask
PostPal a question, read the reply, see the waiting draft with its length out of 280 characters, and click
Confirm or Cancel. The agent drafts; the author decides. Publishing stays plain code that runs only after the
author clicks Confirm (`publish_pending()`), so no prompt can make the page publish.

## Scope

- **In:** one page served from 127.0.0.1, a question box, the agent's reply, the pending draft with a character
  count, Confirm and Cancel buttons, the list of published posts, clear error messages.
- **Out:** sign-in, a public server, editing a draft on the page, hashtag suggestions, any new dependency.

## Requirement 1: Ask a question

**User story:** As an author, I want to type a question on the page and read PostPal's reply, so that I can
use PostPal without a terminal.

### Acceptance criteria

1. WHEN the author submits a non-empty question THEN the system SHALL send it to the agent built by
   `build_agent()` and SHALL show the agent's reply on the page.
2. WHILE the agent is answering the system SHALL show that it is working and SHALL disable the Ask button.
3. IF the author submits an empty question THEN the system SHALL NOT call the agent and SHALL ask for a question.
4. WHEN the author asks in Thai THEN the reply SHALL be in Thai; WHEN in English, in English
   (post-helper Requirement 1.4).

## Requirement 2: See the waiting draft

**User story:** As an author, I want to see the draft PostPal wrote and how long it is, so that I can decide
whether to publish it.

### Acceptance criteria

1. WHEN the agent has saved a draft THEN the system SHALL show the draft text and its length as
   "N/280 characters".
2. WHILE a draft is waiting the system SHALL show the Confirm and Cancel buttons; WHILE no draft is waiting the
   system SHALL hide or disable them.
3. The system SHALL never show a draft longer than 280 characters (the limit is checked in `save_draft`).

## Requirement 3: Confirm publishes, Cancel publishes nothing

**User story:** As an author, I want nothing to go out until I click Confirm, so that I stay in control.

### Acceptance criteria

1. WHEN the author clicks Confirm THEN the system SHALL call `publish_pending()`, save the draft to
   `data/published.json`, show "published" and clear the waiting draft.
2. WHEN the author clicks Cancel THEN the system SHALL call `cancel_pending()`, SHALL NOT publish, SHALL record
   the cancelled draft, show "cancelled" and clear the waiting draft.
3. The system SHALL NOT publish a draft unless the author clicks Confirm. No agent reply, question text or other
   request SHALL publish a draft.
4. IF the author clicks Confirm or Cancel when no draft is waiting THEN the system SHALL publish nothing and SHALL
   show "Nothing to publish." or "Nothing to cancel.".

## Requirement 4: See published posts

**User story:** As an author, I want to see what I have published, so that I know a confirmed post was saved.

### Acceptance criteria

1. WHEN the page loads THEN the system SHALL list the published posts from `data/published.json`, newest first.
2. WHEN the author confirms a draft THEN the system SHALL add it to the list without a full page reload.
3. IF no post has been published yet THEN the system SHALL say so.

## Requirement 5: Local only

**User story:** As an author, I want the page to run only on my laptop, so that nobody else on the network can
use it or publish for me.

### Acceptance criteria

1. The system SHALL listen on 127.0.0.1 only, never on 0.0.0.0 or a public address.
2. WHEN the author runs `uv run python -m web.server` THEN the system SHALL print the local address to open.
3. The system SHALL use only the Python standard library for the server and SHALL NOT add dependencies.

## Requirement 6: When the agent cannot answer

**User story:** As an author, I want a clear message when PostPal cannot answer, so that I am not left waiting or
shown a guess.

### Acceptance criteria

1. IF the agent call fails because the AWS sign-in has expired THEN the system SHALL show
   "PostPal cannot reach Amazon Bedrock. Run aws sso login and try again." and SHALL keep the page usable.
2. IF the agent call fails for any other reason THEN the system SHALL show a short error message and SHALL NOT
   show a made-up reply.
3. WHILE the posts store is unreachable the system SHALL show the agent's "cannot search right now" reply and
   SHALL NOT guess (post-helper Requirement 3).
4. WHEN the next question succeeds THEN the system SHALL answer as normal.
