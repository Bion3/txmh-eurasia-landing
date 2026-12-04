# Website railway rate matching rollout
1. Keep both applications on preview until reviewed. Smoke-test Zhengzhou → Warsaw 40HQ COC versus SOC, 20GP, expired and future dates, and Xi'an → Warsaw LCL 2 CBM / 800 kg with the known fee.
2. With production release approval, apply only the additive website_sale_rates_equipment_v2 migration. Verify it has the original endpoint's explicit public roles, and only returns authorized sales fields. Legacy endpoint remains untouched. Verify anonymous REST calls see the new contract before promoting the website.
3. Promote verified CRM and website previews. Verify the live LCL reference and absence of draft FCL prices. Keep warehouse pickup separate and do not submit an inquiry just to test the calculator.
4. An empty itemized fee list does not establish that extra COC or handling fees are zero. Confirm the supplier's quote scope and validity before authorizing even the single Warsaw pilot. Do not change purchase rates or bulk-authorize existing drafts during the release.
5. Roll back the site alias independently if needed. The additive RPC does not modify rates and can remain while the old website uses its legacy endpoint.
