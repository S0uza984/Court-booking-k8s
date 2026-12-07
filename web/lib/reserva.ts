export function calcularHoraFim(horaInicio: string): string | null {
  if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(horaInicio)) {
    return null;
  }

  const [horaStr, minutoStr, segundoStr] = horaInicio.split(":");
  const horaNum = Number(horaStr);
  const minutoNum = Number(minutoStr);
  const segundoNum = segundoStr ? Number(segundoStr) : 0;

  if (
    horaNum < 0 ||
    horaNum >= 23 ||
    minutoNum < 0 ||
    minutoNum > 59 ||
    segundoNum < 0 ||
    segundoNum > 59
  ) {
    return null;
  }

  const horaFimNum = horaNum + 1;
  return `${horaFimNum.toString().padStart(2, "0")}:00:00`;
}