import { useId, type ButtonHTMLAttributes } from "react";
import { useSelectable } from "../../../accessibility/components";

export const sectionId = "caregiver-dashboard";

// Native controls handle touch, mouse and keyboard. A confirmed hands-free
// selection focuses the field or activates the button using the same DOM action.
export function useControl<T extends HTMLElement>(
  label: string,
  disabled = false,
) {
  const id = useId();
  const { ref, focused } = useSelectable<T>({
    id,
    sectionId,
    label,
    disabled,
    onActivate(method) {
      if (method === "pointer") return;
      const element = document.getElementById(id);
      element?.focus();
      if (element?.matches("button, input[type=checkbox]")) element.click();
    },
  });
  return { id, ref, "data-focused": focused, disabled };
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: string;
};

export function Button({ children, ...props }: ButtonProps) {
  const control = useControl<HTMLButtonElement>(
    props["aria-label"] ?? children,
    props.disabled,
  );
  return (
    <button type="button" {...control} {...props}>
      {children}
    </button>
  );
}
