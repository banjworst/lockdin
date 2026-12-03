import { describeError } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

// Friends and friend requests (connections). my_connections lists both directions; a
// friend's page reads their profile as the signed-in user, so row-level security applies.

export type ConnectionDirection = "incoming" | "outgoing";

export interface Connection {
  connectionId: string;
  userId: string;
  username: string;
  /** Null for a request you sent: their profile stays hidden until they accept. */
  displayName: string | null;
  isAccepted: boolean;
  direction: ConnectionDirection;
}

export interface MyConnections {
  friends: Connection[];
  incoming: Connection[];
  outgoing: Connection[];
}

export interface Friend {
  connectionId: string;
  userId: string;
  username: string;
  displayName: string;
}

const LOAD_ERROR = "Could not load friends. Please try again.";

function fail(context: string, error: unknown): never {
  console.error(`${context}: ${describeError(error)}`);
  throw new Error(LOAD_ERROR);
}

/** Your friends (by name) and your pending requests both ways, newest first. */
export async function listMyConnections(): Promise<MyConnections> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_connections");
  if (error) {
    fail("Failed to list connections", error);
  }
  const all: Connection[] = data.map((row) => ({
    connectionId: row.connection_id,
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    isAccepted: row.status === "accepted",
    direction: row.direction === "outgoing" ? "outgoing" : "incoming",
  }));
  return {
    friends: all
      .filter((c) => c.isAccepted)
      .sort((a, b) => (a.displayName ?? a.username).localeCompare(b.displayName ?? b.username)),
    incoming: all.filter((c) => !c.isAccepted && c.direction === "incoming"),
    outgoing: all.filter((c) => !c.isAccepted && c.direction === "outgoing"),
  };
}

/** The friend with this username, or null if there's no accepted connection with them. */
export async function getFriend(username: string): Promise<Friend | null> {
  const { friends } = await listMyConnections();
  const friend = friends.find((c) => c.username === username.toLowerCase());
  return friend
    ? {
        connectionId: friend.connectionId,
        userId: friend.userId,
        username: friend.username,
        displayName: friend.displayName ?? friend.username,
      }
    : null;
}
