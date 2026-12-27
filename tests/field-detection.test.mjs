import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isBankGatewayHost, isPaymentCardField, isSensitiveField } from '../utils/field-detection.ts';

test('the standard autocomplete tokens mark a card field', () => {
  for (const value of ['cc-number', 'cc-csc', 'cc-exp', 'cc-exp-month', 'cc-name', 'billing cc-number', 'CC-Number']) {
    assert.equal(isPaymentCardField(value, '', ''), true, value);
  }
});

test('a name or id marks a card field when autocomplete does not', () => {
  for (const value of ['cardnumber', 'cardNumber', 'card_number', 'card-num', 'CardNumberInput', 'cardNo', 'card_no', 'cc_number', 'ccnum', 'creditCard', 'credit-card', 'cvv', 'cvv2', 'CVC', 'inputCvv', 'CardNoPart1', 'card[number]', 'card.number', 'payment[card][number]', 'txtCCNo', 'paymentCcNum', 'card_code', 'securityCode', 'cardExpiry', 'cc_exp', 'card_exp', 'cardExpMonth', 'cardexpyear', 'cardExpirationDate', 'cardcvc', 'cvvCode', 'inputcvv2']) {
    assert.equal(isPaymentCardField('off', value, ''), true, `name ${value}`);
    assert.equal(isPaymentCardField('', '', value), true, `id ${value}`);
  }
});

test('ordinary fields that mention cards or look similar stay dictatable', () => {
  for (const value of ['card_title', 'cardName', 'card-note', 'postcard_notes', 'acc_number', 'account_no', 'discard_reason', 'company', 'panel', 'q', 'message', 'cvCompany', 'cvCity', 'cvCoverLetter', 'recvCount', 'card_explanation', 'wildcardExpression', 'scorecard_export_title', 'cardExperience', 'card_expanded', 'cc_expense', '']) {
    assert.equal(isPaymentCardField('', value, value), false, value || '(empty)');
  }
  for (const value of ['off', 'on', 'name', 'street-address', 'tel', 'one-time-code']) {
    assert.equal(isPaymentCardField(value, '', ''), false, value);
  }
});

test('Iranian bank gateways are recognised by their domain', () => {
  for (const host of ['shaparak.ir', 'sadad.shaparak.ir', 'sep.shaparak.ir', 'bpm.shaparak.ir']) {
    assert.equal(isBankGatewayHost(host), true, host);
  }
  for (const host of ['notshaparak.ir', 'shaparak.ir.example.com', 'example.ir', '']) {
    assert.equal(isBankGatewayHost(host), false, host || '(empty)');
  }
});

test('password and card fields end a dictation, ordinary fields do not', () => {
  class Input {
    constructor(type, name = '') {
      Object.assign(this, { type, name, id: '' });
    }
    getAttribute() {
      return null;
    }
  }
  class TextArea {}
  Object.assign(globalThis, { HTMLInputElement: Input, HTMLTextAreaElement: TextArea, location: { hostname: 'shop.example' } });
  assert.equal(isSensitiveField(new Input('password')), true);
  assert.equal(isSensitiveField(new Input('text', 'cardNumber')), true);
  assert.equal(isSensitiveField(new Input('tel', 'cvv2')), true);
  assert.equal(isSensitiveField(new Input('number', 'cardNumber')), true);
  assert.equal(isSensitiveField(new Input('number', 'quantity')), false);
  assert.equal(isSensitiveField(new Input('text', 'title')), false);
  assert.equal(isSensitiveField(new Input('checkbox', 'save_card_number')), false);
  assert.equal(isSensitiveField(new TextArea()), false);
  assert.equal(isSensitiveField(null), false);
  globalThis.location = { hostname: 'sep.shaparak.ir' };
  assert.equal(isSensitiveField(new Input('text', 'title')), true);
  assert.equal(isSensitiveField(new TextArea()), true);
});
