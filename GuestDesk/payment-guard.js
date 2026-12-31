'use strict'
// Guardrails for accidental pastes. Never use a free-text field as a payment form.
function paymentRisk(value){
 if(typeof value==='string'){
  const s=value.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'')
  return /(?:^|[^\d])(?:\d[ .-]?){13,19}(?!\d)/.test(s)||
   /\b(?:cvv2?|cvc2?|card security code|card verification(?: code)?|routing(?: number| no)?|aba number|account (?:number|no)|bank account|iban|credit card|debit card|card number|sort code|swift code|pan)\b[\s:#=.-]{0,12}(?:[a-z]{2})?\d{3}/i.test(s)||
   /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/.test(s)
 }
 if(typeof value==='number')return Number.isInteger(value)&&value>=1e14
 if(!value||typeof value!=='object')return false
 return Object.entries(value).some(([k,v])=>/^(?:creditcard|cardnumber|cardno|debitcard|bankaccount|accountnumber|routingnumber|iban|cvv2?|cvc2?|cardsecuritycode|cardexpiry|paymentcard|pan)$/i.test(k.replace(/[^a-z0-9]/gi,''))||(!(['uid','stayKey','id','merge','groupId'].includes(k)&&typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(v))&&paymentRisk(v)))
}
const paymentWarning='Remove payment details. Use the hotel’s approved payment system for cards and bank accounts.'
if(typeof module!=='undefined')module.exports={paymentRisk,paymentWarning}

