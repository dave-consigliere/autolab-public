export function buildSimulationCSVDataUrl(
  result: any,
  isFrequencyMode: boolean
): string {
  let csvContent = 'data:text/csv;charset=utf-8,';
  if (isFrequencyMode) {
    csvContent +=
      'Frequence (rad/s),Gain (dB),Phase (deg),Reel,Imaginaire\n';
    result.omega.forEach((w: number, index: number) => {
      csvContent += `${w},${result.magnitude[index]},${result.phase[index]},${result.real[index]},${result.imag[index]}\n`;
    });
  } else {
    csvContent += 'Temps (s),Amplitude\n';
    result.time.forEach((t: number, index: number) => {
      csvContent += `${t},${result.amplitude[index]}\n`;
    });
  }
  return encodeURI(csvContent);
}

export function downloadCSV(encodedUri: string, filename: string): void {
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportSimulationCSV(result: any, isFrequencyMode: boolean): void {
  const encodedUri = buildSimulationCSVDataUrl(result, isFrequencyMode);
  const filename = 'autolab_data.csv';
  downloadCSV(encodedUri, filename);
}
