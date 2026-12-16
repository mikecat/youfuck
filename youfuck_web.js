"use strict";

window.addEventListener("DOMContentLoaded", () => {
  const e = (() => {
    const e = {};
    document.querySelectorAll("[id]").forEach((elem) => e[elem.id] = elem);
    Object.freeze(e);
    return e;
  })();

  const asyncNop = (() => {
    const taskQueue = [];
    const callbackMessage = "1dbf7480-6ca3-4221-b7a0-5d0d47322baf";

    window.addEventListener("message", (event) => {
      if (event.source === window && event.data === callbackMessage) {
        event.stopPropagation();
        if (taskQueue.length > 0) taskQueue.shift()();
      }
    }, true);

    const rawOrigin = new URL(location.href).origin;
    const origin = rawOrigin === "null" ? "*" : rawOrigin;
    return () => {
      return new Promise((resolve) => {
        taskQueue.push(resolve);
        window.postMessage(callbackMessage, origin);
      });
    };
  })();

  let running = false;
  let requestStop = false;
  let outputData = "";

  e.runButton.addEventListener("click", async () => {
    if (running) return;
    running = true;
    requestStop = false;
    outputData = "";
    e.outputArea.value = "";
    e.codeArea.disabled = true;
    e.inputArea.disabled = true;
    e.runButton.disabled = true;
    e.stopButton.disabled = false;
    const eofValue = e.eofm1.checked ? -1 : 0;
    const outputCodePoint = e.outputTypeCodePoint.checked;
    const inputArray = e.inputTypeCodePoint.checked
      ? Array.from(e.inputArea.value, (c) => c.codePointAt(0))
      : new TextEncoder().encode(e.inputArea.value);
    let inputPtr = 0;
    const outputBufferBytes = [];
    let outputBuffer = 0;
    let outputExpectedSize = 0;
    try {
      await interpretYoufuck(
        e.codeArea.value,
        {
          readFunc: () => inputPtr < inputArray.length ? inputArray[inputPtr++] : eofValue,
          writeFunc: (value) => {
            if (outputCodePoint) {
              try {
                outputData += String.fromCodePoint(value);
              } catch {
                outputData += `\\u{${value.toString(16)}}`;
              }
            } else {
              const byte = value & 0xff;
              if (outputExpectedSize > 0 && (byte & 0xc0) !== 0x80) {
                outputData += outputBufferBytes.map((v) => `\\x${v.toString(16).padStart(2, "0")}`).join("");
                outputExpectedSize = 0;
              }
              if (outputExpectedSize > 0) {
                outputBufferBytes.push(byte);
                outputBuffer = (outputBuffer << 6) | (byte & 0x3f);
                outputExpectedSize--;
                if (outputExpectedSize <= 0) outputData += String.fromCodePoint(outputBuffer);
              } else {
                if ((byte & 0x80) === 0x00) {
                  outputData += String.fromCharCode(byte);
                } else if ((byte & 0xe0) === 0xc0) {
                  outputBufferBytes.splice(0, outputBufferBytes.length, byte);
                  outputBuffer = byte & 0x1f;
                  outputExpectedSize = 1;
                } else if ((byte & 0xf0) === 0xe0) {
                  outputBufferBytes.splice(0, outputBufferBytes.length, byte);
                  outputBuffer = byte & 0x0f;
                  outputExpectedSize = 2;
                } else if ((byte & 0xf8) === 0xf0) {
                  outputBufferBytes.splice(0, outputBufferBytes.length, byte);
                  outputBuffer = byte & 0x07;
                  outputExpectedSize = 3;
                } else {
                  outputData += `\\x${byte.toString(16).padStart(2, "0")}`;
                }
              }
            }
          },
          elementBits: e.elemSize32.checked ? 32 : 8,
          callback: async () => {
            e.outputArea.value = outputData;
            await asyncNop();
            return !requestStop;
          },
        }
      );
      if (outputExpectedSize > 0) {
        outputData += outputBufferBytes.map((v) => `\\x${v.toString(16).padStart(2, "0")}`).join("");
        outputExpectedSize = 0;
      }
    } catch (error) {
      if (outputExpectedSize > 0) {
        outputData += outputBufferBytes.map((v) => `\\x${v.toString(16).padStart(2, "0")}`).join("");
        outputExpectedSize = 0;
      }
      outputData += (outputData.length > 0 ? "\n" : "") + "エラー：" + error.message;
    }
    e.outputArea.value = outputData;
    running = false;
    e.codeArea.disabled = false;
    e.inputArea.disabled = false;
    e.runButton.disabled = false;
    e.stopButton.disabled = true;
  });

  e.stopButton.addEventListener("click", () => {
    requestStop = true;
  });

  e.runButton.disabled = false;
  e.stopButton.disabled = true;
});
