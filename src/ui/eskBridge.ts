// SPDX-License-Identifier: GPL-3.0-or-later
import { selectControl, type SelectOptionTuple } from './select.js';
import { connector, periodNs, pwmInstances } from '../device/eskBridgeProfile.js';
import { hexBytes, i2cCommand, i2cSpeed, scanAddresses, parseHex, spiCommands, spiReceiveBytes } from '../device/eskBridgeFrames.js';
import { readUsbBoardStatus, runUsbBridge } from '../device/eskUsbHome.js';
import { enhancedI2c, transferBoardI2c, transferBoardSpi, type BoardStatus } from '../device/eskPairedBoard.js';
import { gpioCommand, openOutputs, pwmCommand, pwmTiming, type OutputHandle } from '../device/eskOutputs.js';
import { BridgeUart, eskSerial } from '../device/eskSerial.js';
import { openEthernetUart } from '../device/eskEthernetUart.js';
import { ethernetOutputRoute, openEthernetOutputs } from '../device/eskEthernetOutputs.js';
import { canTransaction, type CanAction } from '../device/eskCan.js';
import { requireField } from '../device/eskUsbSession.js';
function hexNumber(text: string): number {
  requireField(/^(?:0x)?[\da-f]+$/i.test(text.trim()), 'Enter a hexadecimal address or identifier.');
  return parseInt(text.trim(), 16);
}
export function initBridgeTools() {
  const root = document.querySelector<HTMLElement>('#bridge-controls')!;
  const byId = <T extends HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const input = (name: string) => byId<HTMLInputElement>('bus-' + name);
  function picker(id: string, label: string, options: readonly SelectOptionTuple[], initial = options[0]![0]) {
    const control = selectControl(id, label, options, initial);
    byId(id).replaceChildren(control.el);
    return control;
  }
  const choices = (...values: string[]): SelectOptionTuple[] => values.map(v => [v, v]);
  const protocol = picker('bridge-protocol', 'Protocol', [['I2C', 'I²C'], ...choices('UART', 'SPI', 'CAN', 'GPIO', 'PWM')]);
  const transactions: SelectOptionTuple[] = [['read', 'Read'], ['write', 'Write'], ['combined', 'Write then read']];
  let operation = picker('bus-operation', 'Operation', transactions);
  const speed = picker('bus-i2c-speed', 'Bus speed', [['0', 'Default'], ['100000', '100 kHz'], ['400000', '400 kHz']]);
  const unit = picker('bus-unit', 'PWM unit', choices('ns', 'Hz', 'kHz'));
  let lastUnit = unit.value;
  unit.addEventListener('change', () => {
    const field = input('period');
    const ns = field.valueAsNumber;
    const scale = (u: string) => u === 'Hz' ? 1e9 : 1e6;
    const period = lastUnit === 'ns' ? ns : scale(lastUnit) / ns;
    const value = unit.value === 'ns' ? Math.round(period) : scale(unit.value) / period;
    field.min = unit.value === 'ns' ? '1' : '0';
    field.step = unit.value === 'ns' ? '1' : 'any';
    field.value = Number.isFinite(value) && value > 0 ? String(Number(value.toPrecision(12))) : '';
    byId('bus-period-label').textContent = unit.value === 'ns' ? 'Period (ns)' : 'Frequency (' + unit.value + ')';
    lastUnit = unit.value;
  });
  const bits = picker('bus-bits', 'Data bits', choices('8', '7'));
  const parity = picker('bus-parity', 'Parity', choices('none', 'odd', 'even'));
  const stop = picker('bus-stop', 'Stop bits', choices('1', '2'));
  const spiAction = picker('bus-spi-action', 'Operation', [['exchange', 'Transmit and receive'], ['receive', 'Receive']]);
  const mode = picker('bus-mode', 'Mode', choices('0', '1', '2', '3'));
  const canAction = picker('bus-can-action', 'Operation', [['loopback', 'Internal loopback'], ['listen', 'Listen for one frame'], ['send', 'Send frame']]);
  const bitrate = picker('bus-bitrate', 'Bitrate (bit/s)', choices('125000', '250000', '500000', '1000000'), '500000');
  const gpioAction = picker('bus-gpio-action', 'Operation', [['configure', 'Configure outputs'], ['write', 'Write levels']]);
  let timer = picker('bus-timer', 'Timer', [['', 'Unavailable']]);
  let timerKey = '', extended = false;
  function refreshCapabilities() {
    const instances = pwmInstances(board, !!device);
    if (instances.join(',') !== timerKey) {
      timerKey = instances.join(',');
      const options: SelectOptionTuple[] = instances.map(n => [String(n), 'PWM/' + n]);
      if (!options.length) options.push(['', 'Unavailable']);
      timer = picker('bus-timer', 'Timer', options, options.find(([key]) => key === timer.value)?.[0] ?? options[0]![0]);
      timer.addEventListener('change', render);
    }
    const extra = !!board && (device ? board.firmware >= 0x3b00 : enhancedI2c(board));
    if (extra !== extended) {
      extended = extra;
      operation = picker('bus-operation', 'Operation', extra ? [...transactions, ['scan', 'Scan bus']] : transactions);
      operation.addEventListener('change', render);
      byId('bus-i2c-speed').hidden = !extra;
    }
  }
  const pwmMask = picker('bus-pwm-mask', 'Outputs', [['1', 'A'], ['2', 'B'], ['3', 'A and B']]);
  const release = byId<HTMLButtonElement>('bus-release');
  let outputs: OutputHandle | undefined;
  const form = byId<HTMLFormElement>('bridge-form'), run = byId<HTMLButtonElement>('bus-run');
  const port = byId<HTMLButtonElement>('bus-port'), result = byId<HTMLOutputElement>('bridge-result');
  const rx = byId<HTMLOutputElement>('bus-uart-rx');
  let device: USBDevice | undefined, board: BoardStatus | undefined, epoch = 0, busy = false;
  let uart: Pick<BridgeUart,'send'|'receive'|'close'> | undefined;
  let received = new Uint8Array();
  function available(name: string) {
    if (name === 'PWM' && timer.value === '') return false;
    const instance = name === 'PWM' ? Number(timer.value) : 0;
    if (!board?.features.some(f => f.name === name && f.instance === instance && f.enabled)) return false;
    if (device) return name !== 'UART' || !!eskSerial;
    if (name === 'GPIO' || name === 'PWM') return !!ethernetOutputRoute(board, name, instance);
    if (name === 'SPI') return !!board.spiLimits;
    return name === 'I2C' ? !!board.i2cLimits : name === 'UART' && !!board.uartLimits;
  }
  function commandLabel(name: string): string {
    switch (name) {
      case 'GPIO': return gpioAction.value === 'configure' ? 'Configure outputs' : 'Write levels';
      case 'I2C': return operation.value === 'scan' ? 'Scan 0x08-0x77' : 'Run transaction';
      case 'PWM': return 'Apply and start PWM';
      case 'SPI': return spiAction.value === 'receive' ? 'Receive' : 'Transfer';
      case 'UART': return 'Send bytes';
      case 'CAN': return canAction.value === 'listen' ? 'Listen for one frame' : canAction.value === 'send' ? 'Send frame' : 'Internal loopback';
      default: return 'Run transaction';
    }
  }
  function render() {
    byId('bus-gpio-mask-label').textContent = board ? 'Output mask (hex, bits 0–' + (board.firmware >= 0x3200 ? 7 : 6) + ')' : 'Output mask (hex)';
    protocol.disabled = busy || !!uart || !!outputs;
    timer.disabled = busy || !!outputs || timer.value === '';
    const pins = byId('bus-pinout');
    pins.textContent = connector(board, protocol.value, timer.value === '' ? -1 : Number(timer.value));
    pins.hidden = !pins.textContent;
    release.hidden = !outputs;
    release.disabled = busy;
    const name = protocol.value;
    for (const field of form.querySelectorAll<HTMLFieldSetElement>('[data-bus]')) {
      field.hidden = field.dataset.bus !== name;
      field.disabled = field.hidden || busy;
    }
    input('duty-a').disabled = !(Number(pwmMask.value) & 1);
    input('duty-b').disabled = !(Number(pwmMask.value) & 2);
    input('spi-count').max = String(device ? 1020 : board?.spiLimits?.transfer ?? 1020);
    const receive = spiAction.value === 'receive';
    for (const id of ['spi-tx', 'spi-count', 'spi-fill']) {
      const field = input(id);
      field.disabled = id === 'spi-tx' ? receive : !receive;
      field.closest('label')!.hidden = field.disabled;
    }
    const scan = operation.value === 'scan';
    for (const id of ['address', 'write', 'count']) {
      const field = input(id);
      field.disabled = scan || (id === 'write' && operation.value === 'read') ||
        (id === 'count' && operation.value === 'write');
      field.closest('label')!.hidden = field.disabled;
    }
    input('can-id').disabled = input('can-tx').disabled = canAction.value === 'listen';
    input('baud').disabled = bits.disabled = parity.disabled = stop.disabled = !!uart;
    port.disabled = busy || !available('UART');
    port.textContent = uart ? 'Close UART port' : 'Open UART port';
    run.textContent = commandLabel(name);
    run.disabled = busy || !available(name) || (name === 'UART' && !uart) || (name === 'GPIO' && gpioAction.value === 'write' && !outputs);
  }
  const errorText = (e: unknown) => e instanceof Error ? e.message : String(e);
  async function operate(action: (d: USBDevice | undefined, b: BoardStatus, token: number) => Promise<string>) {
    if (busy || !board)
      return;
    const token = epoch;
    busy = true;
    render();
    result.value = 'Working…';
    try {
      const message = await action(device, board, token);
      if (epoch === token)
        result.value = message;
    }
    catch (e) {
      if (epoch === token)
        result.value = errorText(e);
    }
    finally {
      busy = false;
      render();
    }
  }
  async function closeUart() {
    const current = uart;
    uart = undefined;
    if (current)
      await current.close();
  }
  port.onclick = () => void operate(async (device, board, token) => {
    if (uart) {
      await closeUart();
      return 'UART closed';
    }
    requireField(available('UART'), 'UART unavailable.');
    const settings = { baudRate: input('baud').valueAsNumber, dataBits: Number(bits.value),
      parity: parity.value as 'none' | 'odd' | 'even', stopBits: Number(stop.value) };
    const opened = device ? await BridgeUart.open(settings) : await openEthernetUart(board,settings);
    if (epoch !== token) {
      await opened.close();
      return '';
    }
    uart = opened;
    received = new Uint8Array();
    rx.value = '';
    void opened.receive(bytes => {
      if (uart !== opened)
        return;
      const tail = bytes.subarray(-256), keep = received.subarray(Math.max(0, received.length + tail.length - 256));
      received = new Uint8Array(keep.length + tail.length);
      received.set(keep);
      received.set(tail, keep.length);
      rx.value = hexBytes(received);
    }).catch(e => { if (uart === opened)
      result.value = errorText(e); }).finally(async () => {
      if (uart === opened) {
        try {
          await closeUart();
        }
        catch (e) {
          result.value = errorText(e);
        }
        render();
      }
    });
    return 'UART open';
  });
  form.onsubmit = e => {
    e.preventDefault();
    if (run.disabled || !available(protocol.value)) return;
    void operate(async (d, b, token) => {
      if (protocol.value === 'I2C') {
        const op = operation.value, hz = extended ? Number(speed.value) : 0;
        const setup = hz ? [i2cSpeed(hz)] : [];
        if (op === 'scan') {
          requireField(extended, 'Scan is unavailable on this connection.');
          if (!window.confirm('Probe addresses 0x08-0x77 with reads? This can affect attached devices.')) return 'Scan cancelled';
          const data = d ? await runUsbBridge(d, b, 'I2C', [...setup, {op: 4, payload: new Uint8Array(), reply: 0}])
            : await transferBoardI2c(b, 0, new Uint8Array(), 0, hz, true);
          return data.length ? 'ACK: ' + hexBytes(scanAddresses(data)).split(' ').map(n => '0x' + n).join(', ') : 'No addresses acknowledged';
        }
        const tx = op === 'read' ? new Uint8Array() : parseHex(input('write').value);
        requireField(op === 'read' || tx.length, 'Enter I²C write bytes.');
        const address = hexNumber(input('address').value), count = op === 'write' ? 0 : input('count').valueAsNumber;
        const reply = d ? await runUsbBridge(d, b, 'I2C', [...setup, i2cCommand(address, tx, count)])
          : await transferBoardI2c(b, address, tx, count, hz);
        return reply.length ? hexBytes(reply) : tx.length + ' bytes written';
      }
      if (protocol.value === 'UART') {
        const bytes = parseHex(input('uart-tx').value);
        requireField(uart && bytes.length && bytes.length <= 1024, 'Enter 1–1,024 UART bytes.');
        await uart.send(bytes);
        return bytes.length + ' bytes submitted to serial port';
      }
      if (protocol.value === 'GPIO' || protocol.value === 'PWM') {
        const bus = protocol.value, isPwm = bus === 'PWM';
        const instance = isPwm ? Number(timer.value) : 0;
        const mask = Number(pwmMask.value);
        const command = isPwm ? pwmCommand(periodNs(input('period').valueAsNumber, unit.value), mask,
          mask & 1 ? input('duty-a').valueAsNumber : 0, mask & 2 ? input('duty-b').valueAsNumber : 0)
          : gpioCommand(b.firmware, gpioAction.value === 'configure', hexNumber(input('gpio-mask').value), hexNumber(input('gpio-high').value));
        const reconfigure = !!outputs;
        if (!outputs) {
          const handle = d ? await openOutputs(d, b, bus, instance) : await openEthernetOutputs(b, bus, instance);
          if (epoch !== token) {
            await handle.close();
            return '';
          }
          outputs = handle;
          void handle.done.catch(report => { if (epoch === token) result.value = errorText(report); })
            .finally(() => { if (outputs === handle) { outputs = undefined; render(); } });
        }
        const handle = outputs;
        // Reconfigure a running timer only after the device has confirmed it stopped.
        if (isPwm && reconfigure) await handle.send({op: 7, payload: new Uint8Array(), reply: 0});
        await handle.send(command);
        if (!isPwm) return 'GPIO outputs held';
        const timing = pwmTiming(await handle.send({op: 4, payload: new Uint8Array(), reply: 20}));
        await handle.send({op: 6, payload: new Uint8Array(), reply: 0});
        return 'PWM running · ' + timing;
      }

      if (protocol.value === 'SPI') {
        const tx = spiAction.value === 'receive'
          ? spiReceiveBytes(input('spi-count').valueAsNumber, input('spi-fill').value)
          : parseHex(input('spi-tx').value);
        const spiMode = Number(mode.value), hz = input('clock').valueAsNumber;
        const reply = d ? await runUsbBridge(d, b, 'SPI', spiCommands(spiMode, hz, tx))
          : await transferBoardSpi(b, spiMode, hz, tx);
        return 'RX (MISO) · ' + hexBytes(reply);
      }
      if (!d) throw new Error('This protocol requires USB.');
      if (protocol.value === 'CAN') {
        const action = canAction.value as CanAction;
        const identity = await readUsbBoardStatus(d);
        requireField(identity.deviceId === b.deviceId && identity.boot === b.boot, 'Board changed. Refresh Home.');
        return canTransaction(d, action, Number(bitrate.value), action === 'listen' ? 0 : hexNumber(input('can-id').value), action === 'listen' ? new Uint8Array() : parseHex(input('can-tx').value));
      }
      throw new Error('Unknown Bridge protocol.');
    });
  };
  release.onclick = () => void operate(async () => {
    await outputs?.close();
    return 'Outputs stopped and released';
  });
  for (const control of [timer, pwmMask, gpioAction]) control.addEventListener('change', render);
  protocol.addEventListener('change', () => { result.value = ''; render(); });
  spiAction.addEventListener('change', () => { result.value = ''; render(); });
  operation.addEventListener('change', render);
  canAction.addEventListener('change', render);
  window.addEventListener('pagehide', () => {
    epoch++;
    void closeUart().catch(() => {});
    void outputs?.close().catch(() => {});
  });
  render();
  return (next?: USBDevice, status?: BoardStatus) => {
    if (next !== device || status?.boot !== board?.boot || status?.deviceId !== board?.deviceId) {
      epoch++;
      void outputs?.close().catch(() => {});
      result.value = rx.value = '';
      void closeUart().catch(() => { });
    }
    device = next;
    board = status;
    refreshCapabilities();
    render();
  };
}
