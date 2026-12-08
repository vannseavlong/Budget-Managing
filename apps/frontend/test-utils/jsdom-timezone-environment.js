/**
 * jsdom test environment that pins the time zone for one test file:
 *
 *   /**
 *    * @jest-environment ./test-utils/jsdom-timezone-environment.js
 *    * @jest-environment-options {"timezone": "Asia/Tokyo"}
 *    *\/
 *
 * Setting process.env.TZ inside a test has no effect (Jest sandboxes
 * `process.env`), so it is set here on the real process and restored on
 * teardown, leaving other suites in the same worker untouched.
 */
const JsdomEnvironment = require('jest-environment-jsdom').TestEnvironment;

class JsdomTimezoneEnvironment extends JsdomEnvironment {
  constructor(config, context) {
    super(config, context);
    this.timezone = config.projectConfig.testEnvironmentOptions?.timezone;
  }

  async setup() {
    await super.setup();
    if (this.timezone) {
      this.previousTimezone = process.env.TZ;
      process.env.TZ = this.timezone;
    }
  }

  async teardown() {
    if (this.timezone) {
      if (this.previousTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = this.previousTimezone;
    }
    await super.teardown();
  }
}

module.exports = JsdomTimezoneEnvironment;
