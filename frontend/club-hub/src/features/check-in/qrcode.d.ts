declare module 'qrcode' {
  // Browser subset used by OrganizerCheckIn; avoids Node-only encoder types.
  const QRCode: {
    toString(text: string, options: {
      type: 'svg';
      errorCorrectionLevel: 'L' | 'M' | 'Q' | 'H';
      margin: number;
      width: number;
    }): Promise<string>;
  };
  export default QRCode;
}
