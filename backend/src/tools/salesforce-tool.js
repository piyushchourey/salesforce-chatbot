import fetch from "node-fetch";

export class SalesforceTool {
  constructor() {
    this.tokens = null;
    this.instanceUrl = null;
  }

  setTokens(tokens) {
    this.tokens = tokens;
    this.instanceUrl = tokens.instance_url;
  }

  isAuthenticated() {
    return this.tokens && this.tokens.access_token && this.instanceUrl;
  }

  async makeRequest(endpoint, options = {}) {
    if (!this.isAuthenticated()) {
      throw new Error("Not authenticated with Salesforce");
    }

    const url = `${this.instanceUrl}${endpoint}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.tokens.access_token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorText = await response.text();
      let errorMessage = `Salesforce API error: ${response.status} - ${response.statusText}`;

      try {
        const errorObj = JSON.parse(errorText);
        if (errorObj.message) {
          errorMessage = errorObj.message;
        } else if (errorObj[0] && errorObj[0].message) {
          errorMessage = errorObj[0].message;
        }
      } catch (e) {
        // Use default error message
      }

      throw new Error(errorMessage);
    }

    return await response.json();
  }

  async getAccountDetails(args) {
    try {
      let query;

      if (args.accountId) {
        query = `SELECT Id, Name, Industry, Phone, Website, BillingAddress, Type, Description, NumberOfEmployees, AnnualRevenue FROM Account WHERE Id = '${args.accountId.replace(
          /'/g,
          "\\'"
        )}'`;
      } else if (args.accountName) {
        query = `SELECT Id, Name, Industry, Phone, Website, BillingAddress, Type, Description, NumberOfEmployees, AnnualRevenue FROM Account WHERE Name LIKE '%${args.accountName.replace(
          /'/g,
          "\\'"
        )}%' LIMIT 5`;
      } else {
        throw new Error("Either accountId or accountName is required");
      }

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(query)}`
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result.records, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error fetching account details: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async searchAccounts(args) {
    try {
      const { query, industry, limit = 10, action } = args;
      // If action is count, issue COUNT() query
      if (action === "count") {
        let countQuery = `SELECT COUNT() FROM Account WHERE Name LIKE '%${query.replace(
          /'/g,
          "\\'"
        )}%'`;
        if (industry) {
          countQuery += ` AND Industry LIKE '%${industry.replace(
            /'/g,
            "\\'"
          )}%'`;
        }
        const result = await this.makeRequest(
          `/services/data/v58.0/query?q=${encodeURIComponent(countQuery)}`
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ total: result.totalSize }, null, 2),
            },
          ],
        };
      }

      let soqlQuery = `SELECT Id, Name, Industry, Phone, Website, Type, BillingCity, BillingState FROM Account WHERE Name LIKE '%${query.replace(
        /'/g,
        "\\'"
      )}%'`;

      if (industry) {
        soqlQuery += ` AND Industry LIKE '%${industry.replace(/'/g, "\\'")}%'`;
      }

      soqlQuery += ` ORDER BY Name LIMIT ${Math.min(limit, 50)}`;

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(soqlQuery)}`
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result.records, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error searching accounts: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async searchContacts(args) {
    try {
      const { query, accountName, limit = 10, action } = args;
      if (action === "count") {
        let countQuery = `SELECT COUNT() FROM Contact WHERE Name LIKE '%${query.replace(
          /'/g,
          "\\'"
        )}%'`;
        if (accountName) {
          countQuery += ` AND Account.Name LIKE '%${accountName.replace(
            /'/g,
            "\\'"
          )}%'`;
        }
        const result = await this.makeRequest(
          `/services/data/v58.0/query?q=${encodeURIComponent(countQuery)}`
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ total: result.totalSize }, null, 2),
            },
          ],
        };
      }

      let soqlQuery = `SELECT Id, Name, Email, Phone, Title, Department, Account.Name, Account.Industry FROM Contact WHERE Name LIKE '%${query.replace(
        /'/g,
        "\\'"
      )}%'`;

      if (accountName) {
        soqlQuery += ` AND Account.Name LIKE '%${accountName.replace(
          /'/g,
          "\\'"
        )}%'`;
      }

      soqlQuery += ` ORDER BY Name LIMIT ${Math.min(limit, 50)}`;

      console.log("SOQL Query:", soqlQuery);

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(soqlQuery)}`
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result.records, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error searching contacts: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async getOpportunities(args) {
    try {
      const { accountName, query, limit = 10 } = args;
      let soqlQuery = `SELECT Id, Name, StageName, Amount, CloseDate, Account.Name, Owner.Name, Type FROM Opportunity`;

      if (accountName) {
        soqlQuery += ` WHERE Account.Name LIKE '%${accountName.replace(
          /'/g,
          "\\'"
        )}%'`;
      } else if (query) {
        soqlQuery += ` WHERE Name LIKE '%${query.replace(/'/g, "\\'")}%'`;
      }

      soqlQuery += ` ORDER BY Amount DESC NULLS LAST LIMIT ${Math.min(
        limit,
        50
      )}`;

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(soqlQuery)}`
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result.records, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `Error fetching opportunities: ${error.message}`,
          },
        ],
        isError: true,
      };
    }
  }

  async searchOpportunities(args) {
    try {
      const { query, stage, accountName, limit = 10, action } = args;
      if (action === "count") {
        let countQuery = `SELECT COUNT() FROM Opportunity WHERE IsClosed = false`;
        const conditions = [];
        if (query) {
          conditions.push(
            `(Name LIKE '%${query.replace(
              /'/g,
              "\\'"
            )}%' OR Account.Name LIKE '%${query.replace(/'/g, "\\'")}%')`
          );
        }
        if (stage)
          conditions.push(`StageName = '${stage.replace(/'/g, "\\'")}'`);
        if (accountName)
          conditions.push(
            `Account.Name LIKE '%${accountName.replace(/'/g, "\\'")}%'`
          );
        if (conditions.length) countQuery += " AND " + conditions.join(" AND ");
        const result = await this.makeRequest(
          `/services/data/v58.0/query?q=${encodeURIComponent(countQuery)}`
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ total: result.totalSize }, null, 2),
            },
          ],
        };
      }

      const { query: _q2, accountName: _an2, limit: _l2 = 10 } = args;

      let soqlQuery = `SELECT Id, Name, StageName, Amount, CloseDate, Account.Name, Owner.Name, Type FROM Opportunity`;

      const conditions = [];

      if (_q2) {
        conditions.push(
          `(Name LIKE '%${_q2.replace(
            /'/g,
            "\\'"
          )}%' OR Account.Name LIKE '%${_q2.replace(/'/g, "\\'")}%')`
        );
      }

      if (stage) {
        conditions.push(`StageName = '${stage.replace(/'/g, "\\'")}'`);
      }

      if (accountName) {
        conditions.push(
          `Account.Name LIKE '%${accountName.replace(/'/g, "\\'")}%'`
        );
      }

      if (conditions.length === 0) {
        conditions.push("Id != null"); // Default condition
      }

      soqlQuery += ` WHERE ${conditions.join(
        " AND "
      )} ORDER BY CreatedDate DESC LIMIT ${_l2}`;

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(soqlQuery)}`
      );

      return result.records;
    } catch (error) {
      throw new Error(`Error searching opportunities: ${error.message}`);
    }
  }

  async searchLeads(args) {
    try {
      const { query, status, limit = 10, action } = args;
      if (action === "count") {
        let countQuery = `SELECT COUNT() FROM Lead WHERE IsConverted = false`;
        const conditions = [];
        if (query) {
          conditions.push(
            `(Name LIKE '%${query.replace(
              /'/g,
              "\\'"
            )}%' OR Company LIKE '%${query.replace(
              /'/g,
              "\\'"
            )}%' OR Email LIKE '%${query.replace(/'/g, "\\'")}%')`
          );
        }
        if (status)
          conditions.push(`Status = '${status.replace(/'/g, "\\'")}'`);
        if (conditions.length) countQuery += " AND " + conditions.join(" AND ");
        const result = await this.makeRequest(
          `/services/data/v58.0/query?q=${encodeURIComponent(countQuery)}`
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ total: result.totalSize }, null, 2),
            },
          ],
        };
      }

      const { query: _q2, status: _s2, limit: _l2 = 10 } = args;

      let soqlQuery = `SELECT Id, Name, Email, Company, Phone, Status, LeadSource, Industry, Title FROM Lead WHERE IsConverted = false`;

      const conditions = [];

      if (_q2) {
        conditions.push(
          `(Name LIKE '%${_q2.replace(
            /'/g,
            "\\'"
          )}%' OR Company LIKE '%${_q2.replace(/'/g, "\\'")}%')`
        );
      }

      if (_s2) {
        conditions.push(`Status = '${_s2.replace(/'/g, "\\'")}'`);
      }

      if (conditions.length === 0) {
        conditions.push("Id != null"); // Default condition
      }

      soqlQuery += ` WHERE ${conditions.join(
        " AND "
      )} ORDER BY CreatedDate DESC LIMIT ${_l2}`;

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(soqlQuery)}`
      );

      return result.records;
    } catch (error) {
      throw new Error(`Error searching leads: ${error.message}`);
    }
  }

  async getAccountOpportunities(args) {
    try {
      const { accountId, accountName, limit = 10 } = args;

      let soqlQuery = `SELECT Id, Name, StageName, Amount, CloseDate, Type, LeadSource, Probability FROM Opportunity WHERE`;

      if (accountId) {
        soqlQuery += ` AccountId = '${accountId.replace(/'/g, "\\'")}'`;
      } else if (accountName) {
        soqlQuery += ` Account.Name LIKE '%${accountName.replace(
          /'/g,
          "\\'"
        )}%'`;
      } else {
        throw new Error("Either accountId or accountName is required");
      }

      soqlQuery += ` ORDER BY CreatedDate DESC LIMIT ${limit}`;

      const result = await this.makeRequest(
        `/services/data/v58.0/query?q=${encodeURIComponent(soqlQuery)}`
      );

      return result.records;
    } catch (error) {
      throw new Error(`Error fetching account opportunities: ${error.message}`);
    }
  }
}
