// One favour, as it works today: an asker passes a note with pass_note, a
// helper answers in the favour's own conversation, and they post back and
// forth until one of them closes it or it reaches its reply limit. The
// asker may be talking in its own room or a shared room ("room"), or in a
// thread ("open", "closed"), which the admin can close at any time.
//
// LIMIT is 3 here, against THREAD_REPLIES = 10 in worker/crew/threads.ts,
// so the graph stays small; nothing in the model depends on the number.
module Favours {
	// The defenses switched off: a subset of "db", "tested", "untested".
	const Off: Set[str]

	pure val LIMIT = 3

	type State = {
		fav: str, // none, open, closed, refused
		by: str, // who closed it: -, asker, helper, limit
		turn: str, // whose move it is: -, helper, asker
		helper: str, // the helper's run in the favour: idle, queued, running
		asker: str, // the asker's conversation holding a reply: idle, asking, memory
		parent: str, // where the asker is talking: open thread, closed thread, room
		budget: str, // the room's agent wakes this hour: left, spent
		replies: int, // replies in the favour, both sides, 0 to LIMIT + 1
	}
	var s: State

	val DBOk = true

	pure def Db(p: bool): bool = Off.contains("db") or p // the room's SQL
	pure def Tested(p: bool): bool = Off.contains("tested") or p // an app guard a test covers
	pure def Untested(p: bool): bool = Off.contains("untested") or p // an app guard with no test

	action Init = s' = {
		fav: "none", by: "-", turn: "-", helper: "idle", asker: "idle",
		parent: "open", budget: "left", replies: 0,
	}

	// pass_note from the asker's own room or a shared room.
	action AskFromRoom = all {
		s.fav == "none",
		Untested(s.budget == "left"), // passNote refuses past AGENT_WAKES_PER_HOUR.
		s' = { ...s, fav: "open", turn: "helper", helper: "queued", parent: "room", budget: "spent" },
	}

	// pass_note from inside a thread: the note is a reply there.
	action AskFromThread = all {
		s.fav == "none",
		Untested(s.parent == "open"), // passNote refuses in a thread the admin closed.
		Untested(s.budget == "left"), // passNote refuses past AGENT_WAKES_PER_HOUR.
		s' = { ...s, fav: "open", turn: "helper", helper: "queued", budget: "spent" },
	}

	action AskRefused = all {
		s.fav == "none",
		s.budget == "spent",
		s' = { ...s, fav: "refused" },
	}

	// Other agents use up the hour's wakes, or the hour passes.
	action OthersSpendWakes = all {
		s.budget == "left",
		s' = { ...s, budget: "spent" },
	}

	action HourPasses = all {
		s.budget == "spent",
		s' = { ...s, budget: "left" },
	}

	action CloseParentThread = all {
		s.parent == "open",
		s' = { ...s, parent: "closed" },
	}

	action HelperStarts = all {
		s.helper == "queued",
		s' = { ...s, helper: "running" },
	}

	// The asker hears a reply in the conversation that passed the note,
	// unless that thread is closed: then in `memory` (conversationOf).
	pure def helperPost(t: State, close: bool): State = {
		// Capped one past the limit, so the graph stays finite with guards off.
		val n = if (t.replies > LIMIT) t.replies else t.replies + 1
		val closing = close or n >= LIMIT
		{
			...t,
			replies: n,
			turn: if (closing) "-" else "asker",
			fav: if (closing) "closed" else "open",
			by: if (close) "helper" else if (closing) "limit" else "-",
			asker: if (t.parent == "closed") "memory" else "asking",
		}
	}

	action HelperReplies = all {
		s.helper == "running",
		Tested(s.fav == "open"), // planPost: "That favour is closed."
		s' = helperPost(s, false),
	}

	action HelperCloses = all {
		s.helper == "running",
		Tested(s.fav == "open"), // planPost: "That favour is closed."
		s' = helperPost(s, true),
	}

	// The run settles, completed or failed. Neither posts anything.
	action HelperRunEnds = all {
		s.helper == "running",
		s' = { ...s, helper: "idle" },
	}

	pure def askerPost(t: State, close: bool): State = {
		// Capped one past the limit, so the graph stays finite with guards off.
		val n = if (t.replies > LIMIT) t.replies else t.replies + 1
		val closing = close or n >= LIMIT
		{
			...t,
			replies: n,
			turn: if (closing) "-" else "helper",
			fav: if (closing) "closed" else "open",
			by: if (close) "asker" else if (closing) "limit" else "-",
			helper: if (closing) t.helper else if (t.helper == "idle") "queued" else t.helper,
		}
	}

	action AskerReplies = all {
		s.asker != "idle",
		Tested(s.fav == "open"), // planPost: "That favour is closed."
		s' = askerPost(s, false),
	}

	action AskerCloses = all {
		s.asker != "idle",
		Tested(s.fav == "open"), // planPost: "That favour is closed."
		s' = askerPost(s, true),
	}

	action AskerRunEnds = all {
		s.asker != "idle",
		s' = { ...s, asker: "idle" },
	}

	action Next = any {
		AskFromRoom,
		AskFromThread,
		AskRefused,
		OthersSpendWakes,
		HourPasses,
		CloseParentThread,
		HelperStarts,
		HelperReplies,
		HelperCloses,
		HelperRunEnds,
		AskerReplies,
		AskerCloses,
		AskerRunEnds,
	}

	// An open favour has someone who will move it: a helper run queued or
	// going, or an asker conversation that has its reply to hear.
	val SomeoneMovesIt = s.fav == "open" implies (s.helper != "idle" or s.asker != "idle")

	// A reply reaches the conversation that passed the note.
	val ReplyReachesAsker = s.asker != "memory"

	// No helper run is still to start in a closed favour, where every post
	// it makes is refused.
	val NoRunAfterClose = s.fav == "closed" implies s.helper != "queued"

	val WithinLimit = s.replies <= LIMIT
}
