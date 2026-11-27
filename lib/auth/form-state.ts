/** Result a Server Action returns to its form via useActionState. */
export interface FormState<TFields extends string = string> {
  /** Message for the whole form, such as "Email or password is incorrect." */
  error?: string;
  /** Success message, such as "Invite sent to @sam." */
  notice?: string;
  /** Message per field, shown under that input. */
  fieldErrors?: Partial<Record<TFields, string>>;
  /** Submitted values to refill the form after an error (never passwords). */
  values?: Partial<Record<TFields, string>>;
}
