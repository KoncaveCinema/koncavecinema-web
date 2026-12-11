// Client code without its own "use client": only the film form (a client module) imports it.

import { cn } from "cn";
import { ArrowDown, ArrowUp, Check, ChevronDown, Plus, X } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import {
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";

import { GENRES } from "@/api/movies/movies-schemas";
import { triggerClass } from "@/components/console/pickers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Command, CommandItem, CommandList } from "@/components/ui/command";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FieldError, fieldClass } from "@/features/auth/form-parts";

import {
  COMMON_LANGUAGES,
  CREW_ROLES,
  MAX_CAST,
  MAX_CREW,
  type FilmFormInput,
  type FilmValues,
} from "./schemas";

/*
 * The film form's credits and details: genres, languages, cast and crew. Rows keep the order
 * they are given in (billing order for the cast), moved with Move up and Move down.
 */

type FilmControl = Control<FilmFormInput, unknown, FilmValues>;

/** Up to 5 genres from the API's list, ticked in a searchable list */
export function GenrePicker({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (genres: string[]) => void;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const full = value.length >= 5;
  // Kept in the API's order, whatever order they were ticked in
  const toggle = (genre: string) =>
    onChange(
      value.includes(genre)
        ? value.filter((chosen) => chosen !== genre)
        : GENRES.filter((item) => item === genre || value.includes(item)),
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          data-placeholder={value.length ? undefined : ""}
          className={triggerClass}
        >
          <span className="truncate">{value.length ? value.join(", ") : "Choose up to 5"}</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent id={listId} className="w-(--radix-popover-trigger-width) min-w-56 p-0">
        <Command>
          <CommandList>
            {GENRES.map((genre) => {
              const chosen = value.includes(genre);
              return (
                <CommandItem
                  key={genre}
                  value={genre}
                  disabled={full && !chosen}
                  onSelect={() => toggle(genre)}
                >
                  {genre}
                  {chosen && <Check className="absolute right-2 size-3.5 text-brand" />}
                </CommandItem>
              );
            })}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** Up to 5 languages as chips: typed (Enter adds) or one of the common ones */
export function LanguagesField({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string[];
  onChange: (languages: string[]) => void;
  invalid?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const full = value.length >= 5;
  const has = (language: string) =>
    value.some((chosen) => chosen.toLowerCase() === language.toLowerCase());
  const add = (language: string) => {
    const clean = language.trim();
    if (clean.length >= 2 && clean.length <= 40 && !has(clean) && !full) {
      onChange([...value, clean]);
    }
    setDraft("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      // Adds the language; never sends the form
      event.preventDefault();
      add(draft);
    }
  };

  return (
    <div className="space-y-3">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {value.map((language) => (
            <li key={language}>
              <Badge variant="outline" className="h-8 gap-1.5 rounded-full pr-1 pl-3 text-sm">
                {language}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="rounded-full"
                  aria-label={`Remove ${language}`}
                  onClick={() => onChange(value.filter((chosen) => chosen !== language))}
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
        placeholder={full ? "5 languages added" : "Type a language, then Enter"}
        aria-invalid={invalid || undefined}
        className={fieldClass}
      />
      {!full && (
        <div className="flex flex-wrap gap-2">
          {COMMON_LANGUAGES.filter((language) => !has(language)).map((language) => (
            <Button
              key={language}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => add(language)}
            >
              <Plus data-icon="inline-start" />
              {language}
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
  const { fields, append, move, remove } = useFieldArray({ control, name: "cast" });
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
  const { fields, append, move, remove } = useFieldArray({ control, name: "crew" });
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
      <FieldError message={errors.crew?.root?.message ?? errors.crew?.message} />
    </div>
  );
}
