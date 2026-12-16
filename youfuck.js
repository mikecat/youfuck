"use strict";

/*
code: Youfuck のソースコード
options: オプションを表すオブジェクト。以下のメンバに対応。(全て任意)
  readFunc: 要素を読み込む非同期関数。引数を0個取り、読み込んだ値を返す デフォルト: 常に0を返す
  writeFunc: 要素を書き出す非同期関数。引数として書き出す値の1個を取る デフォルト: 何もしない
  elementBits: 配列の要素のビット数 (1～32) デフォルト: 8
  callbackInterval: 中断用コールバックを呼び出す間隔 (ステップ数) デフォルト: 1000000
  callback: 中断用コールバックの非同期関数。引数としてステップ数の1個を取り、falseを返すと実行が終了する デフォルト: 常にtrueを返す
  optimize: 連続するポインタ操作、および連続する値操作をまとめるか デフォルト: true

返り値: 実行に費やしたステップ数
*/
async function interpretYoufuck(code, options) {
  const readFunc = options?.readFunc ?? (async () => 0);
  const writeFunc = options?.writeFunc ?? (async () => {});
  const elementBits = options?.elementBits ?? 8;
  const callbackInterval = options?.callbackInterval ?? 1000000;
  const callback = options?.callback ?? (async () => true);
  const optimize = options?.optimize ?? true;

  if (typeof code !== "string") throw new Error("invalid code: must be a string");
  if (typeof readFunc !== "function") throw new Error("invalid readFunc: must be a function");
  if (typeof writeFunc !== "function") throw new Error("invalid writeFunc: must be a function");
  if (
    typeof elementBits !== "number" || isNaN(elementBits) ||
    Math.floor(elementBits) !== elementBits ||
    elementBits < 1 || 32 < elementBits
  ) throw new Error("invalid elementBits: must be an integer between 1 to 32 (inclusive)");
  if (
    typeof callbackInterval !== "number" || isNaN(callbackInterval) || callbackInterval <= 0
  ) throw new Error("invalid callbackInterval: must be a positive number");
  if (typeof callback !== "function") throw new Error("invalid callback: must be a function");

  const MOVE_VALUE = 0;
  const MOVE_PTR = 1;
  const LOOP_START = 2;
  const LOOP_END = 3;
  const IN = 4;
  const OUT = 5;

  // 文字列を命令列に変換する
  const src = Array.from(code).filter((c) => /[FCYOUK]/i.test(c)).map((c) => c.toUpperCase());
  const insnList = [];
  for (let i = 1; i < src.length; i++) {
    switch (src[i - 1]) {
      case "F":
        switch (src[i]) {
          case "U": insnList.push({ op: MOVE_VALUE, delta: 1 }); break;
          case "K": insnList.push({ op: MOVE_VALUE, delta: -1 }); break;
        }
        break;
      case "C":
        switch (src[i]) {
          case "U": insnList.push({ op: MOVE_PTR, delta: 1 }); break;
          case "K": insnList.push({ op: MOVE_PTR, delta: -1 }); break;
        }
        break;
      case "Y":
        switch (src[i]) {
          case "U": insnList.push({ op: LOOP_START }); break;
          case "K": insnList.push({ op: LOOP_END }); break;
        }
        break;
      case "O":
        switch (src[i]) {
          case "U": insnList.push({ op: IN }); break;
          case "K": insnList.push({ op: OUT }); break;
        }
        break;
    }
  }

  // 連続するデータ操作・ポインタ操作をまとめる
  if (optimize) {
    for (let i = 0; i < insnList.length; i++) {
      if (insnList[i].op === MOVE_VALUE || insnList[i].op === MOVE_PTR) {
        let j;
        let delta = 0;
        for (j = i; j < insnList.length && insnList[j].op === insnList[i].op; j++) {
          delta += insnList[j].delta;
        }
        if (j > i + 1) {
          insnList.splice(i, j - i, { op: insnList[i].op, delta });
        }
      }
    }
  }

  // ジャンプ先を記録する
  {
    const jumpStack = [];
    for (let i = 0; i < insnList.length; i++) {
      if (insnList[i].op === LOOP_START) {
        jumpStack.push(i);
      } else if (insnList[i].op === LOOP_END) {
        if (jumpStack.length === 0) throw new Error("YK without YU");
        const target = jumpStack.pop();
        insnList[target].target = i + 1;
        insnList[i].target = target + 1;
      }
    }
    if (jumpStack.length > 0) throw new Error("YU without YK");
  }

  // プログラムを実行する
  const mask = elementBits === 32 ? 0xffffffff : ((1 << elementBits) >>> 0) - 1;
  const dataArray = [];
  let dataPtr = 0;
  let stepCount = 0;
  let pc = 0;
  for (;;) {
    for (let interval = 0; interval < callbackInterval; interval++) {
      if (pc >= insnList.length) return stepCount;
      const insn = insnList[pc++];
      stepCount++;
      switch (insn.op) {
        case MOVE_VALUE:
          dataArray[dataPtr] = (((dataArray[dataPtr] ?? 0) + insn.delta) & mask) >>> 0;
          break;
        case MOVE_PTR:
          dataPtr += insn.delta;
          break;
        case LOOP_START:
          if ((dataArray[dataPtr] ?? 0) === 0) pc = insn.target;
          break;
        case LOOP_END:
          if ((dataArray[dataPtr] ?? 0) !== 0) pc = insn.target;
          break;
        case IN:
          {
            const value = await readFunc();
            if (typeof value !== "number" || isNaN(value)) throw new Error("read invalid value: must be number");
            dataArray[dataPtr] = (value & mask) >>> 0;
          }
          break;
        case OUT:
          await writeFunc(dataArray[dataPtr] ?? 0);
          break;
      }
    }
    if (!await callback(stepCount)) return stepCount;
  }
}

// Node.js でのインポート用
if (typeof exports !== "undefined") {
  exports.interpretYoufuck = interpretYoufuck;
}
