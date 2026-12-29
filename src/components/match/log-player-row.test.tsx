import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { LogPlayerRow } from "./log-player-row";
import type { DeckSummary } from "@/types";

type Props = React.ComponentProps<typeof LogPlayerRow>;

const deck: DeckSummary = {
  id: "d1",
  commanderName: "Krenko, Mob Boss",
  partnerName: null,
  deckName: "Goblins",
  colorIdentity: ["R"],
  bracket: 5,
};

function renderRow(overrides: Partial<Props> = {}) {
  const props: Props = {
    slot: { type: "registered", userId: "u1", username: "sam", isWinner: false },
    isYou: false,
    decks: [deck],
    onToggleWinner: vi.fn(),
    onRemove: vi.fn(),
    onSelectDeck: vi.fn(),
    onSelectGuestCommander: vi.fn(),
    bracket: 2,
    bracketSource: "default",
    onSelectBracket: vi.fn(),
    ...overrides,
  };
  render(<ul><LogPlayerRow {...props} /></ul>);
  return props;
}

describe("LogPlayerRow", () => {
  it("asks for the bracket when nobody set one, and offers all five", () => {
    const props = renderRow();
    expect(screen.getByText("Set bracket")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /sam's bracket/ }));
    for (const name of ["Exhibition", "Battlecruiser", "Clash", "High-Power", "Unlimited"]) {
      expect(screen.getByText(name)).toBeInTheDocument();
    }
    fireEvent.click(screen.getByText("High-Power"));
    expect(props.onSelectBracket).toHaveBeenCalledWith(4);
  });

  it("shows the bracket carried over from the last game instead of asking", () => {
    renderRow({ bracket: 4, bracketSource: "last-game" });
    expect(screen.getByText("High-Power")).toBeInTheDocument();
    expect(screen.queryByText("Set bracket")).not.toBeInTheDocument();
  });

  it("opens the deck list from the deck field", () => {
    const props = renderRow();
    fireEvent.click(screen.getByRole("button", { name: "sam's deck: Unknown deck. Change" }));
    fireEvent.click(screen.getByRole("option", { name: /Krenko/ }));
    expect(props.onSelectDeck).toHaveBeenCalledWith("d1");
  });

  it("shows a picked deck's own bracket, with nothing to change", () => {
    renderRow({
      slot: { type: "registered", userId: "u1", username: "sam", deckId: "d1", deckFromLastGame: true, isWinner: false },
    });
    expect(screen.getByText("Unlimited")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /bracket/ })).not.toBeInTheDocument();
  });
});
