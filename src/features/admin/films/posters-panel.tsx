"use client";

import { cn } from "cn";
import { ImagePlus } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { toast } from "sonner";

import { ErrorCode, toApiError } from "@/api";
import { ConfirmDialog } from "@/components/console/confirm-dialog";
import { Panel } from "@/components/console/panel";
import { ImageUploadDialog, type PixelSize } from "@/components/console/upload-dialogs";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

import type { AdminFilm, PosterKind } from "@/api/admin/films-schemas";
import { POSTER_RULES, posterProblem } from "./schemas";
import { useRemovePoster, useUploadPoster } from "@/api/admin/films-api";

const SLOTS: {
  kind: PosterKind;
  label: string;
  ratio: number;
  /** Recommended, not required: a smaller image gets a warning and still uploads */
  recommendedSize: PixelSize;
  hint: string;
}[] = [
  {
    kind: "POSTER_LANDSCAPE",
    label: "Landscape",
    ratio: 16 / 9,
    recommendedSize: { width: 1920, height: 1080 },
    hint: "16:9, ideally 1920 × 1080 or larger. The hero, the film page and the watch room; without it they show the portrait.",
  },
  {
    kind: "POSTER_PORTRAIT",
    label: "Portrait",
    ratio: 2 / 3,
    recommendedSize: { width: 1000, height: 1500 },
    hint: "2:3, ideally 1000 × 1500 or larger. Film cards and phones; without it they use the landscape poster.",
  },
];

function uploadRefusal(error: unknown): string {
  const apiError = toApiError(error);
  return apiError.is(ErrorCode.IMAGE_TOO_LARGE)
    ? "That image is over 5 MB. Choose a smaller file."
    : apiError.is(ErrorCode.IMAGE_NOT_UPLOADED)
      ? "The image didn't arrive. Try the upload again."
      : apiError.is(ErrorCode.IMAGE_PROVIDER_UNAVAILABLE, ErrorCode.IMAGE_PROVIDER_ERROR)
        ? "The image host isn't answering. Try again in a few minutes."
        : "The upload didn't finish. Try again.";
}

/** The API's word for removing the only poster of a film that's public */
const ONLY_POSTER = "This is the film's only poster. Upload the other one before removing it.";

function PosterSlot({ film, slot }: { film: AdminFilm; slot: (typeof SLOTS)[number] }) {
  const upload = useUploadPoster();
  const remove = useRemovePoster();
  const [choosing, setChoosing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const current = slot.kind === "POSTER_LANDSCAPE" ? film.posterLandscape : film.posterPortrait;
  const other = slot.kind === "POSTER_LANDSCAPE" ? film.posterPortrait : film.posterLandscape;
  // An announced or published film keeps at least one poster
  const onlyPoster = film.status !== "DRAFT" && !other;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">
          {slot.label} <span className="font-normal text-white/55">· Recommended</span>
        </p>
        <p className="text-xs text-white/55">JPEG, PNG or WebP · 5 MB</p>
      </div>
      <button
        type="button"
        onClick={() => setChoosing(true)}
        aria-label={current ? `Replace the ${slot.label.toLowerCase()} poster` : undefined}
        style={{ aspectRatio: slot.ratio }}
        className={cn(
          "group relative mt-2 grid w-full place-items-center overflow-hidden rounded-xl border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          current ? "border-white/10" : "border-dashed border-white/20 hover:border-white/40",
          slot.kind === "POSTER_PORTRAIT" && "max-w-56",
        )}
      >
        {current ? (
          <>
            <Image
              src={current}
              alt={`${slot.label} poster`}
              fill
              sizes="400px"
              unoptimized
              className="object-cover"
            />
            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-2 text-center text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              Replace
            </span>
          </>
        ) : (
          <span className="flex flex-col items-center gap-2 p-4 text-center text-xs text-white/50">
            <ImagePlus aria-hidden="true" className="size-6 text-white/40" />
            Upload the {slot.label.toLowerCase()} poster
          </span>
        )}
      </button>
      <p className="mt-2 text-xs text-white/55">{slot.hint}</p>
      {current && (
        <Tooltip>
          {/* A disabled button gets no pointer events: the wrapper carries the tooltip */}
          <TooltipTrigger asChild>
            <span className="mt-3 inline-block">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={onlyPoster}
                onClick={() => setRemoving(true)}
              >
                Remove
              </Button>
            </span>
          </TooltipTrigger>
          {onlyPoster && <TooltipContent>{ONLY_POSTER}</TooltipContent>}
        </Tooltip>
      )}

      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title="Remove this poster?"
        description={`The ${slot.label.toLowerCase()} poster is deleted from storage.`}
        confirmLabel="Remove"
        pendingLabel="Removing…"
        tone="danger"
        onConfirm={async () => {
          await remove.mutateAsync({ movieId: film.id, kind: slot.kind });
          toast.success(`${slot.label} poster removed`);
        }}
        explainError={(error) =>
          error.is(ErrorCode.MOVIE_MISSING_POSTERS)
            ? ONLY_POSTER
            : "The poster couldn't be removed. Try again."
        }
      />

      <ImageUploadDialog
        open={choosing}
        onOpenChange={setChoosing}
        title={`${current ? "Replace" : "Upload"} the ${slot.label.toLowerCase()} poster`}
        description={slot.hint}
        ratio={slot.ratio}
        recommendedSize={slot.recommendedSize}
        accept={POSTER_RULES.types.join(",")}
        check={(file) => posterProblem(file)}
        onUpload={async (file, onProgress) => {
          await upload.mutateAsync({ movieId: film.id, kind: slot.kind, file, onProgress });
          toast.success(`${slot.label} poster updated`);
        }}
        explainError={uploadRefusal}
      />
    </div>
  );
}

/** The film's two posters, each uploaded straight to the image host, and removable. */
export function PostersPanel({ film }: { film: AdminFilm }) {
  return (
    <Panel
      id="posters"
      title="Posters"
      description="At least one poster is needed to announce or publish; please upload both."
    >
      <div className="grid gap-8 sm:grid-cols-[minmax(0,1fr)_14rem]">
        {SLOTS.map((slot) => (
          <PosterSlot key={slot.kind} film={film} slot={slot} />
        ))}
      </div>
    </Panel>
  );
}
