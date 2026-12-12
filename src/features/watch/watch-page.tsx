"use client";

import { cn } from "cn";
import {
  ArrowLeft,
  Clapperboard,
  CreditCard,
  Hourglass,
  Loader,
  MessageSquare,
  MessageSquareOff,
  MonitorSmartphone,
  RotateCw,
  SearchX,
  TicketX,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { use, useEffect, useState, type ReactNode } from "react";

import { LiveDot } from "@/components/cinema/live-dot";
import { Button } from "@/components/ui/button";
import { useAuthorizePlayback } from "@/api/stream-security/stream-security-api";
import { useGetTicket } from "@/api/tickets/tickets-api";
import { useSignedIn } from "@/features/auth/require-session";
import { useSession } from "@/features/auth/session";
import { roomName } from "@/features/dashboard/ticket-card";
import { SUPPORT_EMAIL } from "@/features/support/content";
import { useServerClock } from "@/hooks/use-now";
import { ErrorCode, toApiError } from "@/api";
import { formatClock } from "@/lib/format";
import { isSuite, screeningPhase, watchesAtOwnPace } from "@/lib/screening-window";

import { LobbyOverlay } from "./lobby-overlay";
import type { PlaybackEnd } from "./player";
import { FloatingReactions, RoomChat, useRoomChat } from "./room-chat";
import { useRoom } from "./room-store";
import { LobbyCountdown, LocationCheck, RoomMessage } from "./screens";
import { SuiteDoor } from "./suite-door";
import { SuitePanel, SuitePausedOverlay } from "./suite-panel";
import { useSuiteVoice } from "./suite-voice";

// Mux Player loads on this page only, and only in the browser
const Player = dynamic(() => import("./player"), {
  ssr: false,
  loading: () => <div className="aspect-video w-full animate-pulse bg-white/3" />,
});

/** Hides the top bar while the film plays and nobody touches anything */
function useIdle(active: boolean): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!active) return;
    let timer = setTimeout(() => setIdle(true), 3000);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), 3000);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
    };
  }, [active]);
  return active && idle;
}

const CHAT_HIDDEN_KEY = "koncave:chat-hidden";

/** Whether the viewer put the chat away, remembered on this device (never required) */
function useChatHidden() {
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem(CHAT_HIDDEN_KEY) === "1";
    } catch {
      return false;
    }
  });
  const change = (next: boolean) => {
    setHidden(next);
    try {
      localStorage.setItem(CHAT_HIDDEN_KEY, next ? "1" : "0");
    } catch {
      // Storage blocked (a private window): it simply isn't remembered
    }
  };
  return [hidden, change] as const;
}

/**
 * /watch/[ticketId]: the screening room. Every visit opens a fresh room. Next keeps a page left
 * behind and restores it, state and all, on the way back; a room restored like that would hold
 * the playback session it gave back on leaving, and a suite's host would lose the knocks
 * waiting for them when it fell over.
 */
export function WatchPage({ params }: { params: Promise<{ ticketId: string }> }) {
  const [visit, setVisit] = useState(0);
  // Leaving hides the page and runs this; coming back then mounts a new room
  useEffect(() => () => setVisit((count) => count + 1), []);
  return <WatchRoom key={visit} params={params} />;
}

/**
 * The screening room. Counts down to the lobby, asks the API for playback once the doors open,
 * then plays the room's moment. Every refusal has its own screen with the way on; the pass and
 * the API's checks decide, never the page.
 */
function WatchRoom({ params }: { params: Promise<{ ticketId: string }> }) {
  const { ticketId } = use(params);
  const ticket = useGetTicket(ticketId, useSignedIn());
  const [attempt, setAttempt] = useState(0);
  const [ended, setEnded] = useState<PlaybackEnd | null>(null);
  const [picture, setPicture] = useState(false);

  const pass = ticket.data;
  // Each changes a few times an evening, so the room re-renders then, not every second
  const phase = useServerClock((now) => (pass && now !== null ? screeningPhase(pass, now) : null));
  const over = useServerClock(
    (now) => pass !== undefined && now !== null && now >= Date.parse(pass.accessEndsAt),
  );
  const paid = pass?.status === "CONFIRMED" || pass?.status === "CHECKED_IN";
  const doorsOpen = paid && !over && (phase === "lobby" || phase === "live" || phase === "ended");

  const ownPace = pass !== undefined && watchesAtOwnPace(pass.tier);
  const suitePass = pass !== undefined && isSuite(pass.tier);

  // Public and suite passes share the room's chat, from the lobby to the end of access. In a
  // suite the same connection carries the knock, the host's controls and the shared clock
  const chatOn = doorsOpen && pass !== undefined && !ownPace;
  useRoomChat(ticketId, chatOn);
  // Joined once the room has answered; a reconnect keeps it, so voice and the suite's panel
  // stay up through a blip rather than starting over
  const joined = useRoom((state) => state.room !== null);
  const admission = useRoom((state) => state.admission);
  const suiteClock = useRoom((state) => state.suite?.clock ?? null);
  // A suite guest is in once the host has let them in (the host always is)
  const inSuite = suitePass && joined && admission === null;
  useSuiteVoice(ticketId, inSuite);

  // Playback is asked for once the doors open (in a suite, once the member is in), and again
  // only when the viewer retries
  const playback = useAuthorizePlayback(ticketId, attempt, doorsOpen && (!suitePass || inSuite));
  const authorization = ended ? undefined : playback.data;
  const playing = authorization !== undefined;
  const idle = useIdle(playing);
  // Waiting in the lobby for the playback grant: the countdown holds the player's spot
  const lobbyHeld = phase === "lobby" && !playing && !ended && (!suitePass || inSuite);

  // The player's script starts loading with the doors, alongside the playback grant
  useEffect(() => {
    if (doorsOpen) void import("./player");
  }, [doorsOpen]);

  const [chatHidden, setChatHidden] = useChatHidden();
  // Outside a suite (knocking, turned away) there is no chat to show
  const showChat = chatOn && !chatHidden && (!suitePass || inSuite);
  const alias = useSession((state) => state.user?.publicScreenAlias ?? undefined);
  // The same seats the pass page counts: claimed passes, not who's in the room right now
  const seatsLeft = pass ? Math.max(0, (pass.suiteSeats ?? 0) - (pass.suiteSeatsTaken ?? 1)) : 0;
  const invite =
    pass?.isSuiteHost && pass.roomInviteCode && seatsLeft > 0
      ? { code: pass.roomInviteCode, seatsLeft }
      : null;

  const retry = () => {
    setEnded(null);
    setAttempt((count) => count + 1);
  };
  const passHref = `/dashboard/tickets/${ticketId}`;
  const backToPass = (
    <Button asChild size="lg" variant="outline">
      <Link href={passHref}>Back to your pass</Link>
    </Button>
  );

  function stage(): ReactNode {
    if (ticket.isPending) return <RoomMessage icon={Loader} title="Opening the room…" />;
    if (ticket.isError || !pass) {
      const missing = toApiError(ticket.error).is(ErrorCode.NOT_FOUND, ErrorCode.FORBIDDEN);
      return missing ? (
        <RoomMessage
          icon={SearchX}
          title="We can't find that pass"
          actions={
            <Button asChild size="lg">
              <Link href="/dashboard/tickets">See my tickets</Link>
            </Button>
          }
        >
          <p>It may belong to another account, or the link is incomplete.</p>
        </RoomMessage>
      ) : (
        <RoomMessage
          icon={RotateCw}
          title="The room couldn't open"
          actions={<Button onClick={() => void ticket.refetch()}>Try again</Button>}
        >
          <p>Check your connection, then try again.</p>
        </RoomMessage>
      );
    }

    if (pass.status === "CANCELLED") {
      return (
        <RoomMessage icon={TicketX} title="This pass was cancelled" actions={backToPass}>
          <p>Your pass shows the reason and where your refund is.</p>
        </RoomMessage>
      );
    }

    const endedScreen = (
      <RoomMessage
        icon={Clapperboard}
        title="This screening has ended"
        actions={
          <>
            <Button asChild size="lg">
              <Link href="/movies">See what&rsquo;s showing</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/dashboard/tickets">My tickets</Link>
            </Button>
          </>
        }
      >
        <p>Thanks for watching on Koncave.</p>
      </RoomMessage>
    );

    const anotherDevice = (title: string) => (
      <RoomMessage
        icon={MonitorSmartphone}
        tone="attention"
        title={title}
        actions={
          <>
            <Button size="lg" onClick={retry}>
              Watch here instead
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/help">Get help</Link>
            </Button>
          </>
        }
      >
        <p>One pass plays on one screen at a time. Stop it on the other device, then watch here.</p>
      </RoomMessage>
    );

    const unpaid = (
      <RoomMessage
        icon={CreditCard}
        tone="attention"
        title="This pass isn't paid yet"
        actions={
          <Button asChild size="lg">
            <Link
              href={
                pass.status === "RESERVED"
                  ? `/checkout/${pass.id}`
                  : `/movies/${pass.movieSlug}/showtimes/${pass.showtimeId}`
              }
            >
              {pass.status === "RESERVED" ? "Continue booking" : "Book again"}
            </Link>
          </Button>
        }
      >
        <p>Finish paying for your seat and the room opens for you.</p>
      </RoomMessage>
    );

    if (!paid) return unpaid;
    if (over) return endedScreen;
    if (phase === "upcoming") {
      return (
        <LobbyCountdown
          startTime={pass.startTime}
          lobbyOpensAt={pass.lobbyOpensAt}
          actions={backToPass}
        />
      );
    }

    // A suite opens to its members only: a guest knocks and the host lets them in
    if (suitePass && !inSuite) return <SuiteDoor backToPass={backToPass} />;

    if (authorization) {
      return (
        <Player
          ticketId={ticketId}
          title={pass.movieTitle}
          ownPace={ownPace}
          idle={idle}
          authorization={authorization}
          // An ended session is asked for again at once (the API resumes it when it can);
          // only authorize-playback's own refusal says another device has the pass
          onPictureChange={setPicture}
          overlay={suitePass ? <SuitePausedOverlay /> : chatOn ? <FloatingReactions /> : undefined}
          suiteClock={suitePass ? suiteClock : undefined}
          onEnd={(reason) => (reason === "session-ended" ? retry() : setEnded(reason))}
        />
      );
    }
    if (ended === "closed") return endedScreen;
    if (ended === "another-device") return anotherDevice("This pass is playing on another device");
    if (!playback.error || toApiError(playback.error).is(ErrorCode.STREAM_NOT_OPEN)) {
      // The lobby's countdown at once, in the player's own spot, while the player loads
      return lobbyHeld ? (
        <div className="relative aspect-video w-full">
          <LobbyOverlay
            startsAt={Date.parse(pass.startTime)}
            ownPace={ownPace}
            endsAt={formatClock(pass.accessEndsAt)}
          />
        </div>
      ) : (
        <RoomMessage icon={Loader} tone="lobby" title="Opening the doors…" />
      );
    }

    const refusalCode = toApiError(playback.error).code;
    switch (refusalCode) {
      case ErrorCode.STREAM_IN_USE_ON_ANOTHER_DEVICE:
        return anotherDevice("Playing on another device");
      case ErrorCode.LOCATION_VERIFICATION_REQUIRED:
        return <LocationCheck onConfirmed={retry} />;
      case ErrorCode.STREAM_CLOSED:
        return endedScreen;
      case ErrorCode.PASS_NOT_CONFIRMED:
        return unpaid;
      case ErrorCode.RATE_LIMITED:
        return (
          <RoomMessage
            icon={Hourglass}
            tone="attention"
            title="Too many tries in a row"
            actions={<Button onClick={retry}>Try again</Button>}
          >
            <p>Wait a minute, then try again.</p>
          </RoomMessage>
        );
      case ErrorCode.STREAM_NOT_READY:
        return (
          <RoomMessage
            icon={Hourglass}
            tone="attention"
            title="The film will be available soon"
            actions={<Button onClick={retry}>Try again</Button>}
          >
            <p>
              It hasn&rsquo;t arrived yet. Your pass is safe; come back closer to the time, or
              we&rsquo;ll be in touch. Questions? Email{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="underline underline-offset-4">
                {SUPPORT_EMAIL}
              </a>{" "}
              with your pass number, {pass.seatIdentifier}.
            </p>
          </RoomMessage>
        );
      default:
        return (
          <RoomMessage
            icon={RotateCw}
            title="The screening couldn't start"
            actions={<Button onClick={retry}>Try again</Button>}
          >
            <p>Check your connection, then try again.</p>
          </RoomMessage>
        );
    }
  }

  // Live while the film plays: a film shorter than its slot ends before the schedule says so
  const status =
    pass && phase === "live" && !over && ended === null
      ? { label: "Live", tone: "live" as const }
      : pass && phase === "lobby"
        ? { label: "Lobby open", tone: "lobby" as const }
        : null;
  // The chat's column is held while the pass loads, so the film doesn't shift when it opens
  const chatColumn = showChat || (ticket.isPending && !chatHidden);

  return (
    // Clipped so the scaled, blurred poster can't widen the page; clip (not hidden) keeps the
    // header sticky. With the chat beside it, the room is exactly one screen high
    <div
      className={cn(
        "relative isolate flex min-h-svh flex-col overflow-clip bg-black",
        chatColumn && "lg:h-svh",
      )}
    >
      {/* The poster stays behind the room until the film's picture shows */}
      {pass && !(playing && picture) && (
        <Image
          src={pass.posterLandscape || pass.posterPortrait}
          alt=""
          fill
          sizes="100vw"
          className="-z-10 scale-110 object-cover opacity-25 blur-2xl"
        />
      )}

      <header
        className={cn(
          "sticky top-0 z-30 flex h-16 items-center gap-4 bg-linear-to-b from-black/90 to-transparent px-4 transition-opacity duration-500 sm:px-6",
          idle && "pointer-events-none opacity-0",
        )}
      >
        <Link
          href={passHref}
          aria-label="Back to your pass"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-white/8 transition-colors hover:bg-white/15"
        >
          <ArrowLeft className="size-4.5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base font-bold">{pass?.movieTitle ?? " "}</p>
          {pass && (
            <p className="truncate text-xs text-white/50">
              {roomName(pass.tier)}
              {/* The API's end of access for this pass, never worked out here. Once the film
                  plays, the player shows it (in full screen too) */}
              {ownPace && !playing && ` · Access ends at ${formatClock(pass.accessEndsAt)}`}
            </p>
          )}
        </div>
        {chatOn && (
          <Button
            size="sm"
            variant="ghost"
            aria-pressed={!chatHidden}
            className="shrink-0"
            onClick={() => setChatHidden(!chatHidden)}
          >
            {chatHidden ? (
              <MessageSquare data-icon="inline-start" />
            ) : (
              <MessageSquareOff data-icon="inline-start" />
            )}
            {chatHidden ? "Show chat" : "Hide chat"}
          </Button>
        )}
        {status && (
          <span className="flex shrink-0 items-center gap-2 rounded-full border border-white/12 bg-black/60 px-3 py-1 text-xs font-semibold">
            <LiveDot tone={status.tone} />
            {status.label}
          </span>
        )}
      </header>

      <main
        id="main"
        className={cn(
          "flex flex-1 flex-col justify-center",
          // Wide screens: the chat against the right edge, the film centred in the rest
          chatColumn && "gap-4 px-4 lg:min-h-0 lg:flex-row lg:items-stretch lg:gap-6 lg:pl-0",
        )}
      >
        <div className={cn("flex min-w-0 flex-col justify-center", chatColumn && "lg:flex-1")}>
          {/* Playing, the 16:9 stage fits the screen under the header and above the credit
              line, so nothing scrolls; full screen is the player's own button */}
          <div
            className={cn(
              "mx-auto w-full",
              !playing && !lobbyHeld
                ? "max-w-5xl"
                : chatColumn
                  ? "max-w-[min(100%,calc((100svh-9rem)*16/9))]"
                  : "max-w-[min(100%,calc((100svh-7rem)*16/9))]",
            )}
          >
            {stage()}
          </div>
        </div>
        {showChat ? (
          <div className="flex flex-col gap-4 lg:min-h-0 lg:w-88 lg:shrink-0">
            {suitePass && <SuitePanel ticketId={ticketId} alias={alias} invite={invite} />}
            <RoomChat
              ticketId={ticketId}
              closing={phase === "ended" || ended !== null}
              className="h-[55svh] lg:h-auto lg:min-h-0 lg:flex-1"
            />
          </div>
        ) : (
          chatColumn && <div aria-hidden="true" className="hidden lg:block lg:w-88 lg:shrink-0" />
        )}
      </main>

      <footer className="flex flex-col items-center gap-4 px-4 py-6 text-center text-xs text-white/55">
        <p>
          <a href="https://db-ip.com" className="underline-offset-4 hover:underline">
            IP Geolocation by DB-IP
          </a>
        </p>
      </footer>
    </div>
  );
}
