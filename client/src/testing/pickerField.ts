import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

export const pickerInput = (scope: HTMLElement, label: string): HTMLInputElement => {
  const input = within(scope).getAllByLabelText(label).find((element) => element instanceof HTMLInputElement);
  if (!(input instanceof HTMLInputElement)) throw new Error(`No hay un selector de fecha con la etiqueta «${label}»`);
  return input;
};

export const typeInPicker = (scope: HTMLElement, label: string, text: string): void => {
  fireEvent.change(pickerInput(scope, label), { target: { value: text } });
};

export const openPicker = async (scope: HTMLElement, label: string): Promise<HTMLElement> => {
  const field = within(scope).getByRole("group", { name: label });
  await userEvent.click(within(field).getByRole("button", { name: /^Elegí la fecha/ }));
  const dialogs = await screen.findAllByRole("dialog");
  return dialogs[dialogs.length - 1];
};
