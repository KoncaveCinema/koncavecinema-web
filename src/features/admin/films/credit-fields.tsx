// Client code without its own "use client": only the film form (a client module) imports it.

import { cn } from "cn";
import { ArrowDown, ArrowUp, ChevronDown, ClipboardPaste, Plus, X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import {
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { FieldError, fieldClass } from "@/features/auth/form-parts";

import {
  CREW_ROLES,
  MAX_CAST,
  MAX_CREW,
  parseCast,
  parseCrew,
  type FilmFormInput,
  type FilmValues,
  type PastedCredits,
} from "./schemas";

/*
 * The film form's credits and details: genres, languages, cast and crew. Rows keep the order
 * they are given in (billing order for the cast), moved with Move up and Move down.
 */

type FilmControl = Control<FilmFormInput, unknown, FilmValues>;

/** How many suggestions show at once: the ones matching what's typed */
const SHOWN_SUGGESTIONS = 8;

/**
 * Up to 5 short labels as chips (genres, languages): typed, Enter or a comma adds one, or one of
 * the suggestions. Each 2 to 40 characters, and no repeats ignoring case, as the API takes them.
 */
export function TagsField({
  id,
  value,
  onChange,
  suggestions,
  noun,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions: readonly string[];
  /** "genre" or "language", for the placeholder and the remove buttons */
  noun: string;
  invalid?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const full = value.length >= 5;
  const has = (tag: string) => value.some((chosen) => chosen.toLowerCase() === tag.toLowerCase());
  const add = (tag: string) => {
    const clean = tag.trim();
    if (clean.length >= 2 && clean.length <= 40 && !has(clean) && !full) {
      onChange([...value, clean]);
    }
    setDraft("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      // Adds the tag; never sends the form
      event.preventDefault();
      add(draft);
    }
  };
  const typed = draft.trim().toLowerCase();
  const offered = suggestions
    .filter((tag) => !has(tag) && tag.toLowerCase().includes(typed))
    .slice(0, SHOWN_SUGGESTIONS);

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((tag) => (
            <li key={tag}>
              <Badge variant="outline" className="h-8 gap-1.5 rounded-full pr-1 pl-3 text-sm">
                {tag}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="rounded-full"
                  aria-label={`Remove ${tag}`}
                  onClick={() => onChange(value.filter((chosen) => chosen !== tag))}
                >
                  <X />
                </Button>
              </Badge>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => draft.trim() && add(draft)}
        maxLength={40}
        disabled={full}
        placeholder={full ? `5 ${noun}s added` : `Type a ${noun}, then Enter`}
        aria-invalid={invalid || undefined}
        className={fieldClass}
      />
      {!full && offered.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {offered.map((tag) => (
            <Button key={tag} type="button" variant="outline" size="xs" onClick={() => add(tag)}>
              <Plus data-icon="inline-start" />
              {tag}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Move up, Move down and Remove for one row */
function RowActions({
  label,
  index,
  count,
  move,
  remove,
}: {
  label: string;
  index: number;
  count: number;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1 sm:pt-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${label} up`}
        disabled={index === 0}
        onClick={() => move(index, index - 1)}
      >
        <ArrowUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${label} down`}
        disabled={index === count - 1}
        onClick={() => move(index, index + 1)}
      >
        <ArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Remove ${label}`}
        onClick={() => remove(index)}
      >
        <X />
      </Button>
    </div>
  );
}

const rowClass = "flex flex-col gap-3 sm:flex-row sm:items-start";

/**
 * Many credits at once: a list pasted in one format, shown as rows before it is added. Lines
 * that don't follow the format are listed by number, and nothing is added until they're fixed.
 */
function PasteCredits<Row>({
  noun,
  format,
  example,
  parse,
  describe,
  max,
  current,
  onAdd,
}: {
  /** "cast member" or "crew credit" */
  noun: string;
  format: string;
  example: string;
  parse: (text: string) => PastedCredits<Row>;
  /** A row as the preview shows it: the person, and their part or role */
  describe: (row: Row) => { primary: string; secondary?: string };
  max: number;
  /** Rows already in the form */
  current: number;
  onAdd: (rows: Row[], replace: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [replace, setReplace] = useState(false);
  const textId = useId();
  const { rows, problems } = parse(text);
  const room = max - (replace ? 0 : current);
  const tooMany = rows.length > room;
  const close = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setText("");
      setReplace(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <ClipboardPaste data-icon="inline-start" />
          Paste a list
        </Button>
      </DialogTrigger>
      <DialogContent className="border border-white/10 bg-surface-1 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-display text-lg font-bold">Paste a list</DialogTitle>
          <DialogDescription className="text-white/55">
            One per line, as <span className="font-mono text-white/80">{format}</span>.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <label htmlFor={textId} className="text-xs font-semibold tracking-wide text-white/80">
              List
            </label>
            <Textarea
              id={textId}
              rows={7}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={example}
              className="mt-2 font-mono text-sm"
            />
          </div>
          {problems.length > 0 && (
            <div role="alert" className="text-sm text-destructive">
              <p>
                {problems.length === 1 ? "This line doesn't" : "These lines don't"} follow{" "}
                <span className="font-mono">{format}</span>:
              </p>
              <ul className="mt-1 space-y-0.5">
                {problems.map((problem) => (
                  <li key={problem.line} className="truncate">
                    Line {problem.line}: {problem.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {rows.length > 0 && (
            <div>
              <p className="text-xs font-semibold tracking-wide text-white/80">
                {rows.length} {rows.length === 1 ? noun : `${noun}s`} to add
              </p>
              <ol className="mt-2 max-h-56 divide-y divide-white/8 overflow-y-auto rounded-xl border border-white/10">
                {rows.map((row, index) => {
                  const { primary, secondary } = describe(row);
                  return (
                    <li key={index} className="flex gap-3 px-3 py-2 text-sm">
                      <span className="w-6 shrink-0 text-white/55 tabular-nums">{index + 1}.</span>
                      <span className="min-w-0">
                        <span className="font-semibold">{primary}</span>
                        {secondary && <span className="text-white/60"> · {secondary}</span>}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
          {current > 0 && (
            <label className="flex items-center gap-2.5 text-sm text-white/80">
              <Checkbox checked={replace} onCheckedChange={(value) => setReplace(value === true)} />
              Replace the {current} already in the form
            </label>
          )}
          {tooMany && (
            <p role="alert" className="text-sm text-destructive">
              Only {room} more fit: a film takes up to {max}.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!rows.length || problems.length > 0 || tooMany}
            onClick={() => {
              onAdd(rows, replace);
              close(false);
            }}
          >
            {replace ? "Replace" : "Add"} {rows.length || ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The cast in billing order: a name, and the part when it's credited */
export function CastFields({
  control,
  register,
  errors,
}: {
  control: FilmControl;
  register: UseFormRegister<FilmFormInput>;
  errors: FieldErrors<FilmFormInput>;
}) {
  const { fields, append, move, remove, replace } = useFieldArray({ control, name: "cast" });
  return (
    <div className="space-y-3">
      {fields.length > 0 && (
        <ol className="space-y-3">
          {fields.map((field, index) => {
            const rowErrors = errors.cast?.[index];
            const label = `cast member ${index + 1}`;
            return (
              <li key={field.id} className={rowClass}>
                <span className="w-6 shrink-0 text-xs text-white/55 tabular-nums sm:pt-4">
                  {index + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <input
                    {...register(`cast.${index}.name`)}
                    placeholder="Name"
                    aria-label={`Name of ${label}`}
                    aria-invalid={Boolean(rowErrors?.name)}
                    className={fieldClass}
                  />
                  <FieldError message={rowErrors?.name?.message} />
                </div>
                <div className="min-w-0 flex-1">
                  <input
                    {...register(`cast.${index}.part`)}
                    placeholder="Part (optional)"
                    aria-label={`Part played by ${label}`}
                    aria-invalid={Boolean(rowErrors?.part)}
                    className={fieldClass}
                  />
                  <FieldError message={rowErrors?.part?.message} />
                </div>
                <RowActions
                  label={label}
                  index={index}
                  count={fields.length}
                  move={move}
                  remove={remove}
                />
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={fields.length >= MAX_CAST}
          onClick={() => append({ name: "", part: "" })}
        >
          <Plus data-icon="inline-start" />
          Add cast member
        </Button>
        <PasteCredits
          noun="cast member"
          format="Name - Part"
          example={[
            "Henry Coxe - English documentary photographer (lead)",
            "Ini Dima-Okojie - Female lead",
            "Nkem Owoh",
          ].join("\n")}
          parse={parseCast}
          describe={(row) => ({ primary: row.name, secondary: row.part || undefined })}
          max={MAX_CAST}
          current={fields.length}
          onAdd={(rows, all) => (all ? replace(rows) : append(rows))}
        />
      </div>
      <FieldError message={errors.cast?.root?.message ?? errors.cast?.message} />
    </div>
  );
}

/** The crew in display order: a role (suggested, or any) and a name */
export function CrewFields({
  control,
  register,
  setValue,
  errors,
}: {
  control: FilmControl;
  register: UseFormRegister<FilmFormInput>;
  setValue: UseFormSetValue<FilmFormInput>;
  errors: FieldErrors<FilmFormInput>;
}) {
  const { fields, append, move, remove, replace } = useFieldArray({ control, name: "crew" });
  return (
    <div className="space-y-3">
      {fields.length > 0 && (
        <ol className="space-y-3">
          {fields.map((field, index) => {
            const rowErrors = errors.crew?.[index];
            const label = `crew credit ${index + 1}`;
            return (
              <li key={field.id} className={rowClass}>
                <div className="min-w-0 flex-1">
                  <div className="relative">
                    <input
                      {...register(`crew.${index}.role`)}
                      placeholder="Role, e.g. Director"
                      aria-label={`Role of ${label}`}
                      aria-invalid={Boolean(rowErrors?.role)}
                      className={cn(fieldClass, "pr-11")}
                    />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Choose a role for ${label}`}
                          className="absolute top-1/2 right-2 -translate-y-1/2"
                        >
                          <ChevronDown />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {CREW_ROLES.map((role) => (
                          <DropdownMenuItem
                            key={role}
                            onSelect={() =>
                              setValue(`crew.${index}.role`, role, {
                                shouldDirty: true,
                                shouldValidate: true,
                              })
                            }
                          >
                            {role}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <FieldError message={rowErrors?.role?.message} />
                </div>
                <div className="min-w-0 flex-1">
                  <input
                    {...register(`crew.${index}.name`)}
                    placeholder="Name"
                    aria-label={`Name for ${label}`}
                    aria-invalid={Boolean(rowErrors?.name)}
                    className={fieldClass}
                  />
                  <FieldError message={rowErrors?.name?.message} />
                </div>
                <RowActions
                  label={label}
                  index={index}
                  count={fields.length}
                  move={move}
                  remove={remove}
                />
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={fields.length >= MAX_CREW}
          onClick={() => append({ role: "", name: "" })}
        >
          <Plus data-icon="inline-start" />
          Add crew credit
        </Button>
        <PasteCredits
          noun="crew credit"
          format="Role: Name"
          example={[
            "Director: Ifan Ifeanyi Michael",
            "Producer: Kelechi Freeman Ukadike, Melvin Oduah",
            "Composer: Kulanen Ikyo",
          ].join("\n")}
          parse={parseCrew}
          describe={(row) => ({ primary: row.name, secondary: row.role })}
          max={MAX_CREW}
          current={fields.length}
          onAdd={(rows, all) => (all ? replace(rows) : append(rows))}
        />
      </div>
      <FieldError message={errors.crew?.root?.message ?? errors.crew?.message} />
    </div>
  );
}
