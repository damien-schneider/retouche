import { commands, type Notice } from "../../app/contract.gen";
import { followSize } from "../../app/follow-size";
import { IconButton } from "../../ui/buttons";
import { CloseIcon } from "../../ui/icons";
import { MistralKeyCard } from "./mistral-key-card";
import { PermissionsCard } from "./permissions-card";
import { failureText, problemText } from "./problem-text";

const followCard = followSize(({ height, width, x, y }) => {
  void commands.fitCard({ height, width, x, y });
});

/** Puts a glass of its own under the card, for as long as it is there. */
function fitCard(card: HTMLElement | null): () => void {
  const stopFollowing = followCard(card);
  return () => {
    stopFollowing();
    void commands.fitCard(null);
  };
}

/** Above the orb: what keeps the person from recording, or what went wrong. */
export function NoticeCard({ notice }: { notice: Notice }) {
  return (
    <section
      className="w-90 p-3.5 transition-opacity duration-300 starting:opacity-0"
      ref={fitCard}
    >
      <NoticeContent notice={notice} />
    </section>
  );
}

function NoticeContent({ notice }: { notice: Notice }) {
  switch (notice.kind) {
    case "failure": {
      return <Problem text={failureText(notice.failure)} />;
    }
    case "mistralKey": {
      return <MistralKeyCard isRefused={notice.isRefused} />;
    }
    case "permissions": {
      return <PermissionsCard missing={notice.missing} />;
    }
    case "recording": {
      return <Problem text={problemText(notice.problem)} />;
    }
  }
}

function Problem({ text }: { text: string }) {
  return (
    <div className="flex items-start gap-2">
      <p className="grow text-pretty select-text" role="alert">
        {text}
      </p>
      <IconButton
        className="-mt-1.5 -mr-1.5"
        label="Dismiss"
        onClick={() => {
          void commands.dismissNotice();
        }}
      >
        <CloseIcon />
      </IconButton>
    </div>
  );
}
