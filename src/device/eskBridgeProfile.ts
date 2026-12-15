// SPDX-License-Identifier: GPL-3.0-or-later
import type { BoardStatus } from './eskPairedBoard.js';
import { requireField } from './eskUsbSession.js';

export function pwmInstances(board: BoardStatus | undefined, usb: boolean): number[] {
  if (!board) return [];
  return board.features.filter(f => f.name === 'PWM' && f.enabled && Number.isInteger(f.instance) &&
    f.instance >= 0 && f.instance <= 255 && (usb || board.outputRoutes?.some(r =>
      r.serviceId === 12 && r.instanceId === f.instance))).map(f => f.instance).sort((a, b) => a - b);
}

const pairs = [[8, 7], [3, 5], [4, 6], [1, 2]];
export function connector(board: BoardStatus | undefined, bus: string, timer: number): string {
  if (board?.hardwareId !== 0x534b3634 || board.firmware < 0x3b00) return '';
  const pins: Record<string, string> = {
    I2C: 'I2C2 / J1.1 SDA, J1.3 SCL',
    UART: 'J1.5 TX, J1.6 RX',
    SPI: 'J2.1 MOSI, J2.3 MISO, J2.5 SCLK, J2.6 CS0',
    CAN: 'J1.2 RX, J1.4 TX (logic level)',
    GPIO: 'GPIO 0-7 / J3.1-8 in order',
  };
  const pair = pairs[timer];
  if (bus === 'PWM' && pair) return 'A: J3.' + pair[0] + ' / B: J3.' + pair[1];
  return pins[bus] ?? '';
}

export function periodNs(value: number, unit: string): number {
  const ns = unit === 'ns' ? value : Math.round((unit === 'Hz' ? 1e9 : 1e6) / value);
  requireField(['ns', 'Hz', 'kHz'].includes(unit) && Number.isInteger(ns) && ns > 0 && ns <= 0xffffffff,
    'Choose a positive period or frequency within the supported range.');
  return ns;
}
